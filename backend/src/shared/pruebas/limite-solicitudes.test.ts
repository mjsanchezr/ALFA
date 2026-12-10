// Pruebas del límite de intentos de las rutas públicas de autenticación: por correo y por IP,
// Qué prueba: backend/src/app.ts, backend/src/config/env.ts, backend/src/shared/http/errores.ts,
//   backend/src/shared/middleware/limite-solicitudes.ts.
// Diagramas: componentes (33), shared/pruebas (src > shared).
// ventana de tiempo, activación por configuración y saltos de proxy de confianza (TRUST_PROXY).
import express from 'express';
import request from 'supertest';
import { crearApp } from '../../app';
import { cargarEnv } from '../../config/env';
import { manejadorDeErrores } from '../http/errores';
import { limitarSolicitudes, porIp } from '../middleware/limite-solicitudes';
import { env } from '../../../tests/ayudantes';

// Cuerpos que fallan la validación (400) sin llegar a la base de datos: el límite se cuenta antes.
const loginInvalido = (email: string) => ({ email, clave: '' });

describe('límite de intentos en las rutas públicas de autenticación', () => {
  // App con límites bajos (2 intentos de login por correo, 1 de recuperar y de restablecer) para alcanzarlos rápido.
  const conLimite = () =>
    crearApp(
      cargarEnv({
        ...process.env,
        LIMITE_AUTH: 'true',
        LIMITE_LOGIN_MAX: '2',
        LIMITE_RECUPERAR_MAX: '1',
        LIMITE_RESTABLECER_MAX: '1',
      }),
    );

  it('responde 429 con Retry-After al superar los intentos de un mismo correo', async () => {
    const app = conLimite();
    for (let i = 0; i < 2; i++) {
      const r = await request(app).post('/api/auth/login').send(loginInvalido('a@demo.com'));
      expect(r.status).toBe(400);
    }
    const bloqueado = await request(app).post('/api/auth/login').send(loginInvalido('a@demo.com'));
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body.codigo).toBe('DEMASIADAS_SOLICITUDES');
    expect(Number(bloqueado.headers['retry-after'])).toBeGreaterThan(0);

    // Otro correo desde la misma IP todavía puede intentar.
    const otro = await request(app).post('/api/auth/login').send(loginInvalido('b@demo.com'));
    expect(otro.status).toBe(400);
  });

  it('limita también por IP aunque cambie el correo', async () => {
    const app = conLimite();
    // Por IP se permiten 5 veces los intentos por correo (2 × 5 = 10).
    for (let i = 0; i < 10; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .send(loginInvalido(`u${i}@demo.com`));
      expect(r.status).toBe(400);
    }
    const r = await request(app).post('/api/auth/login').send(loginInvalido('nuevo@demo.com'));
    expect(r.status).toBe(429);
  });

  it('limita la recuperación y el restablecimiento de clave', async () => {
    const app = conLimite();
    await request(app).post('/api/auth/recuperar-clave').send({ email: 'malo' });
    const recuperar = await request(app).post('/api/auth/recuperar-clave').send({ email: 'malo' });
    expect(recuperar.status).toBe(429);

    await request(app).post('/api/auth/restablecer-clave').send({ token: '' });
    const restablecer = await request(app).post('/api/auth/restablecer-clave').send({ token: '' });
    expect(restablecer.status).toBe(429);
  });

  it('está desactivado por defecto en las pruebas (NODE_ENV=test)', async () => {
    expect(env.LIMITE_AUTH).toBeUndefined();
    const app = crearApp(env);
    for (let i = 0; i < 15; i++) {
      const r = await request(app).post('/api/auth/login').send(loginInvalido('a@demo.com'));
      expect(r.status).toBe(400);
    }
  });

  it('reinicia la cuenta al terminar la ventana', async () => {
    let ahora = 0;
    const mini = express();
    mini.get(
      '/x',
      limitarSolicitudes({ maximo: 1, ventanaMs: 1000, clave: porIp }, () => ahora),
      (_req, res) => {
        res.send('ok');
      },
    );
    mini.use(manejadorDeErrores);
    expect((await request(mini).get('/x')).status).toBe(200);
    expect((await request(mini).get('/x')).status).toBe(429);
    ahora = 1000;
    expect((await request(mini).get('/x')).status).toBe(200);
  });

  it('valida los límites configurados', () => {
    expect(() => cargarEnv({ ...process.env, LIMITE_LOGIN_MAX: '0' })).toThrow(/LIMITE_LOGIN_MAX/);
    expect(cargarEnv({ ...process.env, LIMITE_AUTH: 'false' }).LIMITE_AUTH).toBe(false);
  });
});

describe('saltos de proxy de confianza (TRUST_PROXY)', () => {
  // Detrás de Cloudflare y del balanceador de Render, el último valor de X-Forwarded-For es la IP
  // del proxy y la del usuario es la anterior. Con un solo salto de confianza, todos los usuarios
  // compartirían la IP del proxy y el límite por IP los bloquearía a la vez.
  const intentos = async (trustProxy?: string) => {
    const app = crearApp(
      cargarEnv({
        ...process.env,
        LIMITE_AUTH: 'true',
        LIMITE_LOGIN_MAX: '1', // por correo: 1; por IP: 5 veces más
        ...(trustProxy === undefined ? {} : { TRUST_PROXY: trustProxy }),
      }),
    );
    const estados: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', `10.0.0.${i + 1}, 172.16.0.1`) // usuario distinto, mismo proxy
        .send(loginInvalido(`u${i}@demo.com`));
      estados.push(r.status);
    }
    return estados;
  };

  it('por defecto confía en un salto: la IP es la del último proxy', async () => {
    expect(cargarEnv({ ...process.env }).TRUST_PROXY).toBe(1);
    expect(await intentos()).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('con TRUST_PROXY=2 el límite distingue a cada usuario detrás de dos proxies', async () => {
    expect(await intentos('2')).toEqual([400, 400, 400, 400, 400, 400]);
  });

  it('valida el número de saltos', () => {
    expect(cargarEnv({ ...process.env, TRUST_PROXY: '0' }).TRUST_PROXY).toBe(0);
    for (const invalido of ['-1', '6', '1.5', 'dos']) {
      expect(() => cargarEnv({ ...process.env, TRUST_PROXY: invalido })).toThrow(/TRUST_PROXY/);
    }
  });
});
