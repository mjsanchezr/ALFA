/**
 * Punto de entrada de producción: valida el entorno, levanta la API y, si se configura, el worker de correos.
 *
 * Diagramas: componentes (33), Archivos propios de src/ (src); clases (21), caja «utility» server.
 */
import { crearApp } from './app';
import { cargarEnv } from './config/env';
import { iniciarWorkerCorreos } from './worker-correos';

/**
 * Configuración del servidor, leída y validada de las variables de entorno al arrancar.
 */
const env = cargarEnv();
/**
 * Aplicación Express de la API, creada con la configuración del entorno.
 */
const app = crearApp(env);

app.listen(env.PORT, () => {
  console.log(`ALFA API escuchando en http://localhost:${env.PORT}/api`);
  console.log(`Documentación OpenAPI en http://localhost:${env.PORT}/api/docs`);
  if (env.WEB_DIR) console.log(`Aplicación web servida desde ${env.WEB_DIR}`);
});

// En un solo servicio (Render), el worker de correos corre aquí mismo. Si no arranca, la API
// sigue atendiendo: los avisos quedan en la bandeja y los correos esperan en la cola (RNF-10).
if (env.WORKER_EN_PROCESO) {
  iniciarWorkerCorreos(env).catch((err) => console.error('[worker] no pudo iniciar', err));
}
