/**
 * Suite de la API base: ruta de salud, publicación de OpenAPI, 404 con formato común de error
 * y exigencia de token en las rutas de negocio.
 */
import request from 'supertest';
import { appDePrueba } from './ayudantes';

describe('API base', () => {
  const app = appDePrueba();

  it('GET /api/salud responde ok sin autenticación', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'ok', servicio: 'alfa-api' });
  });

  it('publica la especificación OpenAPI', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.info.title).toBe('ALFA API');
  });

  it('una ruta inexistente responde 404 con el formato de error común', async () => {
    const res = await request(app).get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('las rutas de negocio exigen token (RNF-01)', async () => {
    const res = await request(app).get('/api/solicitudes');
    expect(res.status).toBe(401);
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
  });

  it('incluye encabezados de seguridad (helmet)', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
