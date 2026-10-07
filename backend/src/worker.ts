import { cargarEnv } from './config/env';
import { iniciarWorkerCorreos } from './worker-correos';

/** Worker de notificaciones en su propio contenedor (Docker Compose). Ver `worker-correos.ts`. */
async function main(): Promise<void> {
  const detenerWorker = await iniciarWorkerCorreos(cargarEnv());
  const detener = async () => {
    await detenerWorker();
    process.exit(0);
  };
  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
}

main().catch((err) => {
  console.error('[worker] no pudo iniciar', err);
  process.exit(1);
});
