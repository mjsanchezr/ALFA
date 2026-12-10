/**
 * Suite del despliegue en un solo servicio (Render): lectura de las variables de entorno de
 * despliegue, elección del almacén de soportes (disco o PostgreSQL) y servicio del frontend.
 *
 * Qué prueba: backend/src/app.ts, backend/src/config/env.ts,
 *   backend/src/modules/solicitudes/index.ts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { crearApp } from '../src/app';
import { cargarEnv } from '../src/config/env';
import { crearAlmacen, AlmacenDisco, AlmacenPostgres } from '../src/modules/solicitudes';
import type { Pool } from 'pg';

const base = { JWT_SECRET: 'x'.repeat(40) };

describe('Despliegue en un solo servicio (Render)', () => {
  it('lee las opciones del despliegue y conserva los valores por defecto', () => {
    const local = cargarEnv(base);
    expect(local).toMatchObject({ WORKER_EN_PROCESO: false, ALMACEN_SOPORTES: 'disco' });
    expect(local.WEB_DIR).toBeUndefined();

    const render = cargarEnv({
      ...base,
      WORKER_EN_PROCESO: 'true',
      ALMACEN_SOPORTES: 'postgres',
      WEB_DIR: '/app/web',
      SMTP_USUARIO: 'usuario',
      SMTP_CLAVE: 'clave',
    });
    expect(render).toMatchObject({
      WORKER_EN_PROCESO: true,
      ALMACEN_SOPORTES: 'postgres',
      WEB_DIR: '/app/web',
      SMTP_USUARIO: 'usuario',
    });
    expect(() => cargarEnv({ ...base, ALMACEN_SOPORTES: 'nube' })).toThrow(/ALMACEN_SOPORTES/);
  });

  it('elige el almacén de soportes según ALMACEN_SOPORTES (sin S3)', () => {
    const db = {} as Pool;
    expect(crearAlmacen(cargarEnv(base), db)).toBeInstanceOf(AlmacenDisco);
    expect(crearAlmacen(cargarEnv({ ...base, ALMACEN_SOPORTES: 'postgres' }), db)).toBeInstanceOf(
      AlmacenPostgres,
    );
  });

  describe('con WEB_DIR, la API sirve también la aplicación web', () => {
    let carpeta: string;
    let app: ReturnType<typeof crearApp>;

    beforeAll(() => {
      carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'alfa-web-'));
      fs.writeFileSync(path.join(carpeta, 'index.html'), '<!doctype html><title>ALFA</title>');
      fs.mkdirSync(path.join(carpeta, 'assets'));
      fs.writeFileSync(path.join(carpeta, 'assets', 'app.js'), 'console.log("alfa")');
      app = crearApp(cargarEnv({ ...base, WEB_DIR: carpeta }));
    });
    afterAll(() => fs.rmSync(carpeta, { recursive: true, force: true }));

    it('entrega los archivos compilados', async () => {
      const r = await request(app).get('/assets/app.js');
      expect(r.status).toBe(200);
      expect(r.text).toContain('alfa');
    });

    it('las rutas de la web devuelven index.html (recargar en /solicitudes/… funciona)', async () => {
      for (const ruta of ['/', '/solicitudes', '/solicitudes/123', '/empleados', '/consultas']) {
        const r = await request(app).get(ruta);
        expect(r.status).toBe(200);
        expect(r.text).toContain('<title>ALFA</title>');
      }
    });

    it('la API no cambia: /api responde JSON y nunca devuelve la página web', async () => {
      const salud = await request(app).get('/api/salud');
      expect(salud.status).toBe(200);
      expect(salud.body.estado).toBe('ok');
      // Sin token, una ruta de la API responde el error de la API (401), no index.html.
      const inexistente = await request(app).get('/api/no-existe');
      expect(inexistente.status).toBe(401);
      expect(inexistente.body.codigo).toBe('NO_AUTENTICADO');
      expect(inexistente.text).not.toContain('<title>ALFA</title>');
    });
  });
});
