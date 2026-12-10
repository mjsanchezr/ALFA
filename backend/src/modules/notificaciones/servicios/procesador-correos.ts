/**
 * Procesador de la cola de correos: envía cada correo por SMTP y deja la notificación como ENVIADO
 * o, si agota los 3 reintentos, como FALLIDO.
 *
 * Diagramas: componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32); clases (21), cajas CorreoSaliente, «interface» DependenciasProcesador,
 *   TrabajoProcesable, «utility» procesador-correos.
 */
import type { Pool } from 'pg';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import type { TrabajoCorreo } from '../contrato';

/**
 * Procesador de la cola `correos` (RF-NOT-06, RNF-10).
 *
 * "Hasta 3 reintentos" significa el intento inicial más 3 reintentos (4 intentos como
 * máximo). La columna `notificacion.intentos` guarda los reintentos usados (0..3, con un
 * `CHECK` en la base) y `retryCount` es lo que pg-boss ya reintentó ese trabajo.
 */

/**
 * Correo listo para enviar por SMTP.
 *
 * Diagramas: clases (21), caja CorreoSaliente, fila «Datos de entrada y salida (DTO)», columna
 *   «Notificaciones (CU-04)».
 */
export interface CorreoSaliente {
  para: string;
  asunto: string;
  cuerpo: string;
}

/**
 * Lo que necesita el procesador; inyectarlo permite probarlo sin SMTP ni base real.
 *
 * Diagramas: clases (21), caja «interface» DependenciasProcesador, fila «Contratos», columna
 *   «Notificaciones (CU-04)».
 */
export interface DependenciasProcesador {
  /** Envía el correo (SMTP). Si lanza, el intento se considera fallido. */
  enviar(correo: CorreoSaliente): Promise<void>;
  db: Pick<Pool, 'query'>;
  /** Reintentos permitidos después del intento inicial. Por defecto, 3. */
  maxReintentos?: number;
}

/**
 * Trabajo tal como lo entrega pg-boss al worker.
 *
 * Diagramas: clases (21), caja TrabajoProcesable, fila «Datos de entrada y salida (DTO)», columna
 *   «Notificaciones (CU-04)».
 */
export interface TrabajoProcesable {
  data: TrabajoCorreo;
  /** Reintentos que pg-boss ya hizo de este trabajo (0 en el primer intento). */
  retryCount: number;
}

/** Tope de la columna `intentos`: nunca se debe poder violar su CHECK. */
const TOPE_INTENTOS = 3;

/**
 * Procesa un trabajo de la cola: envía el correo y actualiza `notificacion`.
 * Éxito: queda ENVIADO. Fallo con reintentos disponibles: cuenta el intento y relanza el error
 * para que pg-boss reprograme. Fallo sin reintentos: queda FALLIDO y no se relanza.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/worker-correos.ts:32 (iniciarWorkerCorreos)
 * Diagramas: clases (21), caja «utility» procesador-correos, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
export async function procesarCorreo(
  trabajo: TrabajoProcesable,
  deps: DependenciasProcesador,
): Promise<void> {
  const { notificacionId, para, asunto, cuerpo, evento } = trabajo.data;
  const maxReintentos = deps.maxReintentos ?? MAX_REINTENTOS_CORREO;
  const { retryCount } = trabajo;

  // Los errores de base de datos no se capturan: se propagan para que pg-boss reintente.
  const { rows } = await deps.db.query<{ estado_envio: string }>(
    `SELECT estado_envio FROM notificacion WHERE id = $1 AND canal = 'CORREO'`,
    [notificacionId],
  );
  if (rows.length === 0) {
    console.warn(`[worker] la notificación ${notificacionId} no existe; se descarta el trabajo`);
    return;
  }
  if (rows[0].estado_envio === 'ENVIADO') {
    // Reentrega de pg-boss tras una caída del worker: no se envía dos veces.
    console.log(`[worker] la notificación ${notificacionId} ya estaba enviada; no se repite`);
    return;
  }

  try {
    await deps.enviar({ para, asunto, cuerpo });
  } catch (err) {
    if (retryCount < maxReintentos) {
      await deps.db.query(
        `UPDATE notificacion SET intentos = LEAST($2::int, ${TOPE_INTENTOS})
          WHERE id = $1 AND canal = 'CORREO'`,
        [notificacionId, retryCount + 1],
      );
      console.error(
        `[worker] falló el envío de ${evento} a ${para} (reintento ${retryCount + 1} de ${maxReintentos} pendiente):`,
        err,
      );
      throw err; // pg-boss reprograma el trabajo con espera creciente
    }
    await deps.db.query(
      `UPDATE notificacion SET estado_envio = 'FALLIDO', intentos = LEAST($2::int, ${TOPE_INTENTOS})
        WHERE id = $1 AND canal = 'CORREO'`,
      [notificacionId, maxReintentos],
    );
    console.error(
      `[worker] el correo de ${evento} a ${para} agotó los reintentos; queda FALLIDO:`,
      err,
    );
    return; // no se relanza: pg-boss no debe volver a intentarlo
  }

  await deps.db.query(
    `UPDATE notificacion
        SET estado_envio = 'ENVIADO', fecha_envio = now(), intentos = LEAST($2::int, ${TOPE_INTENTOS})
      WHERE id = $1 AND canal = 'CORREO'`,
    [notificacionId, retryCount],
  );
  console.log(`[worker] correo enviado: ${evento} → ${para}`);
}
