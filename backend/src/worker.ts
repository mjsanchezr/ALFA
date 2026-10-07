import type { Job } from 'pg-boss';
import nodemailer, { type Transporter } from 'nodemailer';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { cargarEnv } from './config/env';
import { obtenerPool } from './shared/db/pool';
import { COLA_CORREOS, type TrabajoCorreo } from './modules/notificaciones/contrato';

/**
 * Worker de notificaciones (contenedor aparte, ver Figura 7).
 * Toma los correos que CU-04 encola y los envía fuera de la petición del
 * usuario, con hasta 3 reintentos (RF-NOT-06, RNF-10). Marca la notificación
 * como ENVIADO al lograrlo, o FALLIDO al agotar los reintentos; un fallo de
 * correo nunca afecta la operación que originó el evento.
 */

/** Consulta a la base; se inyecta para poder probar sin PostgreSQL real. */
export interface ConsultorNotificacion {
  query(sql: string, parametros?: unknown[]): Promise<unknown>;
}

export interface DependenciasProcesarCorreo {
  transporte: Pick<Transporter, 'sendMail'>;
  db: ConsultorNotificacion;
  maxReintentos: number;
}

/**
 * Procesa un trabajo de la cola `correos`: envía el correo y actualiza el estado
 * de envío de la notificación.
 * - Éxito → `estado_envio = 'ENVIADO'`, `fecha_envio = now()`, `intentos + 1`.
 * - Fallo con intentos restantes → `intentos + 1` y relanza el error para que
 *   pg-boss reintente.
 * - Fallo en el último intento → `intentos + 1` y `estado_envio = 'FALLIDO'`, sin
 *   relanzar: pg-boss no vuelve a intentarlo y el aviso sigue visible en la app.
 */
export async function procesarCorreo(
  trabajo: Job<TrabajoCorreo>,
  { transporte, db, maxReintentos }: DependenciasProcesarCorreo,
): Promise<void> {
  const { notificacionId, para, asunto, cuerpo, evento } = trabajo.data;

  try {
    await transporte.sendMail({ to: para, subject: asunto, text: cuerpo });
    await db.query(
      `UPDATE notificacion
          SET estado_envio = 'ENVIADO', fecha_envio = now(), intentos = intentos + 1
        WHERE id = $1`,
      [notificacionId],
    );
    console.log(`[worker] correo enviado: ${evento} → ${para}`);
  } catch (err) {
    // retryCount es el número de reintentos ya hechos; el intento actual es retryCount + 1.
    const intentoActual = trabajo.retryCount + 1;
    const sinMasIntentos = intentoActual >= maxReintentos;

    await db.query(
      `UPDATE notificacion
          SET intentos = intentos + 1${sinMasIntentos ? ", estado_envio = 'FALLIDO'" : ''}
        WHERE id = $1`,
      [notificacionId],
    );

    if (sinMasIntentos) {
      console.error(
        `[worker] correo a ${para} agotó ${maxReintentos} intentos; queda FALLIDO:`,
        err,
      );
      return; // no se relanza: pg-boss no debe reintentar más
    }

    console.error(`[worker] error al enviar correo a ${para} (intento ${intentoActual}):`, err);
    throw err; // quedan intentos: pg-boss lo reintentará
  }
}

async function main(): Promise<void> {
  const env = cargarEnv();
  // pg-boss 12 es ESM: se carga de forma diferida para poder importar
  // `procesarCorreo` desde las pruebas (CommonJS) sin arrastrar el módulo ESM.
  const { PgBoss } = await import('pg-boss');
  const boss = new PgBoss(env.DATABASE_URL);
  boss.on('error', (err) => console.error('[worker] error de pg-boss', err));
  await boss.start();

  await boss.createQueue(COLA_CORREOS, {
    retryLimit: MAX_REINTENTOS_CORREO,
    retryDelay: 30,
    retryBackoff: true,
  });

  const db = obtenerPool(env.DATABASE_URL);
  const transporte = nodemailer.createTransport(
    { host: env.SMTP_HOST, port: env.SMTP_PORT, secure: false },
    { from: env.SMTP_REMITENTE },
  );

  await boss.work<TrabajoCorreo>(COLA_CORREOS, async (trabajos) => {
    for (const trabajo of trabajos) {
      await procesarCorreo(trabajo, { transporte, db, maxReintentos: MAX_REINTENTOS_CORREO });
    }
  });

  console.log(`[worker] escuchando la cola "${COLA_CORREOS}"`);

  const detener = async () => {
    await boss.stop();
    process.exit(0);
  };
  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
}

// Solo arranca el worker si se ejecuta directamente; al importarlo (pruebas) no corre main().
if (require.main === module) {
  main().catch((err) => {
    console.error('[worker] no pudo iniciar', err);
    process.exit(1);
  });
}
