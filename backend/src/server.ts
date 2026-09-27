import { crearApp } from './app';
import { cargarEnv } from './config/env';

const env = cargarEnv();
const app = crearApp(env);

app.listen(env.PORT, () => {
  console.log(`ALFA API escuchando en http://localhost:${env.PORT}/api`);
  console.log(`Documentación OpenAPI en http://localhost:${env.PORT}/api/docs`);
});
