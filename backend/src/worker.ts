/**
 * Punto de entrada del worker de correos como proceso independiente (contenedor propio).
 *
 * Diagramas: componentes (33), Archivos propios de src/ (src) y Worker de correos (32); clases
 *   (21), caja «utility» worker.
 */
import { cargarEnv } from './config/env';
import { iniciarWorkerCorreos } from './worker-correos';

/** Worker de notificaciones en su propio contenedor (Docker Compose). Ver `worker-correos.ts`. */
// Arranca el worker y garantiza que se detenga limpiamente al recibir señales del sistema.
// Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
//   Antes:   backend/src/worker.ts:38 (al cargar el archivo)
//   Después: backend/src/config/env.ts:89 (cargarEnv)
//   Después: backend/src/worker-correos.ts:32 (iniciarWorkerCorreos)
// Diagramas: clases (21), caja «utility» worker, fila «Funciones de apoyo», columna «Común a todos
//   los módulos»; componentes (33), Archivos propios de src/ (src) y Worker de correos (32).
async function main(): Promise<void> {
  const detenerWorker = await iniciarWorkerCorreos(cargarEnv());
  /**
   * Detiene el worker de correos y termina el proceso; se ejecuta al recibir las señales SIGINT o
   * SIGTERM.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/worker.ts:18 (main)
   * Diagramas: clases (21), caja «utility» worker, fila «Funciones de apoyo», columna «Común a
   *   todos los módulos»; componentes (33), Archivos propios de src/ (src) y Worker de correos
   *   (32).
   */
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
