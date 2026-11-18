/** Punto de entrada de producción: valida el entorno, levanta la API y, si se configura, el worker de correos. */
import { crearApp } from './app';
import { cargarEnv } from './config/env';
import { iniciarWorkerCorreos } from './worker-correos';

const env = cargarEnv();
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
