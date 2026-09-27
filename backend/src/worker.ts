import { PgBoss } from 'pg-boss';
import nodemailer from 'nodemailer';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { cargarEnv } from './config/env';
import { COLA_CORREOS, type TrabajoCorreo } from './modules/notificaciones/contrato';

/**
 * Worker de notificaciones (contenedor aparte, ver Figura 7).
 * Toma los correos encolados por CU-04 y los envía fuera de la petición
 * del usuario, con hasta 3 reintentos (RF-NOT-06, RNF-10).
 *
 * Esqueleto del Sprint 0: el responsable de CU-04 completa el marcado
 * ENVIADO / FALLIDO de la notificación en el Sprint 3.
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

  const transporte = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
  });

  await boss.work<TrabajoCorreo>(COLA_CORREOS, async (trabajos) => {
    for (const { data } of trabajos) {
      await transporte.sendMail({
        from: env.SMTP_REMITENTE,
        to: data.para,
        subject: data.asunto,
        text: data.cuerpo,
      });
      console.log(`[worker] correo enviado: ${data.evento} → ${data.para}`);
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
