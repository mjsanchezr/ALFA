import { PgBoss } from 'pg-boss';
import nodemailer from 'nodemailer';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { cargarEnv } from './config/env';
import { COLA_CORREOS, type TrabajoCorreo } from './modules/notificaciones/contrato';
import { procesarCorreo } from './modules/notificaciones/procesador-correos';
import { obtenerPool } from './shared/db/pool';

/**
 * Worker de notificaciones (contenedor aparte, ver Figura 7).
 * Toma los correos encolados por CU-04 y los envía fuera de la petición del usuario
 * (RF-NOT-06, RNF-10). Si el envío falla, pg-boss lo reintenta hasta 3 veces con espera
 * creciente; cada intento actualiza `notificacion.intentos`. Al lograrlo marca la
 * notificación ENVIADO; al agotar los reintentos la marca FALLIDO (el aviso en la app
 * sigue visible). Un fallo de correo nunca afecta la operación que originó el evento:
 * ocurre aquí, en otro proceso, después de que esa operación terminó.
 */
async function main(): Promise<void> {
  const env = cargarEnv();
  const boss = new PgBoss(env.DATABASE_URL);
  boss.on('error', (err) => console.error('[worker] error de pg-boss', err));
  await boss.start();

  await boss.createQueue(COLA_CORREOS, {
    retryLimit: MAX_REINTENTOS_CORREO,
    retryDelay: 30,
    retryBackoff: true,
  });

  const db = obtenerPool(env.DATABASE_URL);
  // Si PostgreSQL corta una conexión ociosa del pool (reinicio, failover, un proxy), `pg` emite
  // 'error'; sin este manejador Node lo trata como excepción no capturada y el worker muere.
  db.on('error', (err) => console.error('[worker] error en una conexión ociosa de la base', err));
  const transporte = nodemailer.createTransport(
    { host: env.SMTP_HOST, port: env.SMTP_PORT, secure: false },
    { from: env.SMTP_REMITENTE },
  );

  // `retryCount` ya viene en el trabajo (no requiere includeMetadata). Con lotes de 1,
  // si el envío falla solo se reintenta ese correo y no los de otros destinatarios.
  // Rendimiento (RNF-10: el 99% de los avisos en menos de 5 minutos): con un solo trabajador y
  // sondeo cada 2 s salían unos 30 correos por minuto; cuatro trabajadores con sondeo de 1 s
  // sacan unos 240 por minuto, sin que dos trabajadores tomen el mismo correo.
  const opcionesTrabajador = { batchSize: 1, localConcurrency: 4, pollingIntervalSeconds: 1 };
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

  const detener = async () => {
    await boss.stop();
    process.exit(0);
  };
  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
}

main().catch((err) => {
  console.error('[worker] no pudo iniciar', err);
  process.exit(1);
});
