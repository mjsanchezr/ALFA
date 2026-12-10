// Capa de infraestructura: consume la cola de correos de CU-04 y los envía por SMTP.
// Diagramas: componentes (33), Archivos propios de src/ (src) y Worker de correos (32); clases
//   (21), caja «utility» worker-correos.
import { PgBoss } from 'pg-boss';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import type { Env } from './config/env';
import { COLA_CORREOS, type TrabajoCorreo } from './modules/notificaciones/contrato';
import { procesarCorreo } from './modules/notificaciones/servicios/procesador-correos';
import { crearTransporteSmtp } from './shared/correo/transporte';
import { obtenerPool } from './shared/db/pool';

/**
 * Worker de notificaciones (Figura 7). Toma los correos encolados por CU-04 y los envía fuera
 * de la petición del usuario (RF-NOT-06, RNF-10). Si el envío falla, pg-boss lo reintenta hasta
 * 3 veces con espera creciente; cada intento actualiza `notificacion.intentos`. Al lograrlo marca
 * la notificación ENVIADO; al agotar los reintentos la marca FALLIDO (el aviso en la app sigue
 * visible). Un fallo de correo nunca afecta la operación que originó el evento.
 *
 * Corre en su propio contenedor (`worker.ts`, Docker Compose) o dentro de la API cuando
 * WORKER_EN_PROCESO=true (Render gratis no tiene procesos de fondo). Devuelve cómo detenerlo.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/server.ts:28 (al cargar el archivo)
 *   Antes:   backend/src/worker.ts:18 (main)
 *   Después: backend/src/shared/db/pool.ts:22 (obtenerPool)
 *   Después: backend/src/shared/correo/transporte.ts:18 (crearTransporteSmtp)
 *   Después: backend/src/modules/notificaciones/servicios/procesador-correos.ts:73 (procesarCorreo)
 * Diagramas: clases (21), caja «utility» worker-correos, fila «Funciones de apoyo», columna «Común
 *   a todos los módulos»; componentes (33), Archivos propios de src/ (src) y Worker de correos
 *   (32).
 */
export async function iniciarWorkerCorreos(env: Env): Promise<() => Promise<void>> {
  const boss = new PgBoss(env.DATABASE_URL);
  // pg-boss usa la misma base de datos PostgreSQL como cola; los errores internos solo se registran.
  boss.on('error', (err) => console.error('[worker] error de pg-boss', err));
  await boss.start();

  // Cola con hasta MAX_REINTENTOS_CORREO reintentos y espera creciente (30 s, luego mayor).
  await boss.createQueue(COLA_CORREOS, {
    retryLimit: MAX_REINTENTOS_CORREO,
    retryDelay: 30,
    retryBackoff: true,
  });

  const db = obtenerPool(env.DATABASE_URL);
  // Si PostgreSQL corta una conexión ociosa del pool (reinicio, failover, un proxy), `pg` emite
  // 'error'; sin este manejador Node lo trata como excepción no capturada y el proceso muere.
  db.on('error', (err) => console.error('[worker] error en una conexión ociosa de la base', err));
  const transporte = crearTransporteSmtp(env);

  // `retryCount` ya viene en el trabajo (no requiere includeMetadata). Con lotes de 1,
  // si el envío falla solo se reintenta ese correo y no los de otros destinatarios.
  // Rendimiento (RNF-10: el 99% de los avisos en menos de 5 minutos): con un solo trabajador y
  // sondeo cada 2 s salían unos 30 correos por minuto; cuatro trabajadores con sondeo de 1 s
  // sacan unos 240 por minuto, sin que dos trabajadores tomen el mismo correo.
  const opcionesTrabajador = { batchSize: 1, localConcurrency: 4, pollingIntervalSeconds: 1 };
  // Cada trabajo es un correo pendiente; `procesarCorreo` aplica las reglas de reintento y estado.
  await boss.work<TrabajoCorreo>(COLA_CORREOS, opcionesTrabajador, async (trabajos) => {
    for (const { data, retryCount } of trabajos) {
      await procesarCorreo(
        { data, retryCount },
        {
          db,
          maxReintentos: MAX_REINTENTOS_CORREO,
          enviar: async ({ para, asunto, cuerpo }) => {
            await transporte.sendMail({ to: para, subject: asunto, text: cuerpo });
          },
        },
      );
    }
  });

  console.log(`[worker] escuchando la cola "${COLA_CORREOS}"`);
  return () => boss.stop();
}
