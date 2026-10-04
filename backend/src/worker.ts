import 'dotenv/config'; // <--- Añadir esta línea
import { PgBoss } from 'pg-boss';
import nodemailer from 'nodemailer';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { cargarEnv } from './config/env';
import { COLA_CORREOS, type TrabajoCorreo } from './modules/notificaciones/contrato';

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
    for (const trabajo of trabajos) {
      const { data } = trabajo;
      try {
        await transporte.sendMail({
          from: env.SMTP_REMITENTE,
          to: data.para,
          subject: data.asunto,
          text: data.cuerpo,
        });
        console.log(`[worker] correo enviado: ${data.evento} → ${data.para}`);
      } catch (err) {
        console.error(
          `[worker] error al enviar correo a ${data.para} (intento ${trabajo.retryCount + 1}):`,
          err,
        );
        // Re-lanzar el error para que pg-boss aplique el reintento automático
        throw err;
      }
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
