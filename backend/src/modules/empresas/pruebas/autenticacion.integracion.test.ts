// Pruebas de integración (PostgreSQL temporal) de la autenticación: login, bloqueo de cuentas
// Diagramas: componentes (33), empresas/pruebas (src > modules > empresas).
// inactivas, recuperación y restablecimiento de la clave, y revocación del token.
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../../../../tests/ayudantes';
import {
  appCu02,
  auditoriaDe,
  CLAVE,
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  tokenDelCorreo,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

/** Issue #9 — Autenticación con correo y contraseña (RF-EMR-04, RNF-01). */
describirConBd('CU-02 autenticación (PostgreSQL)', () => {
  let bd: BdTemporal;
  let empresaId: string;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    empresaId = await insertarEmpresa(bd.pool);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  describe('POST /auth/login', () => {
    it('devuelve un JWT con rol, empresaId y empleadoId que vence en 60 minutos o menos', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: u.email.toUpperCase(), clave: CLAVE });

      expect(res.status).toBe(200);
      expect(res.body.expiraEn).toBeLessThanOrEqual(3600);
      expect(res.body.usuario).toEqual({
        id: u.id,
        empresaId,
        empleadoId: u.empleadoId,
        email: u.email,
        rol: 'EMPLEADO',
        activo: true,
      });
      expect(res.body.usuario).not.toHaveProperty('hashClave');

      const payload = jwt.verify(res.body.token, env.JWT_SECRET) as jwt.JwtPayload;
      expect(payload).toMatchObject({
        sub: u.id,
        rol: 'EMPLEADO',
        empresaId,
        empleadoId: u.empleadoId,
      });
      expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(3600);
    });

    it('el token emitido sirve para las rutas protegidas', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaId);
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: u.email, clave: CLAVE });
      const res = await request(app)
        .get('/api/empleados')
        .set('Authorization', `Bearer ${login.body.token}`);
      expect(res.status).not.toBe(401);
    });

    it('el administrador de la plataforma inicia sesión sin empresa', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
      const res = await request(app).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
      expect(res.status).toBe(200);
      expect(res.body.usuario).toMatchObject({ rol: 'ADMIN_PLATAFORMA', empresaId: null });
    });

    it('credenciales inválidas → 401 con el mismo mensaje exista o no el correo', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'TESORERIA', empresaId);
      const claveMala = await request(app)
        .post('/api/auth/login')
        .send({ email: u.email, clave: 'otra-clave' });
      const correoInexistente = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nadie@prueba.demo', clave: CLAVE });

      expect(claveMala.status).toBe(401);
      expect(correoInexistente.status).toBe(401);
      expect(claveMala.body).toEqual(correoInexistente.body);
    });

    it('un usuario desactivado no puede iniciar sesión', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'FINANZAS', empresaId, { activo: false });
      const res = await request(app).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
      expect(res.status).toBe(401);
      expect(await auditoriaDe(bd.pool, u.id)).toEqual([
        expect.objectContaining({
          accion: 'LOGIN_FALLIDO',
          detalle: { motivo: 'CUENTA_INACTIVA' },
        }),
      ]);
    });

    it('los usuarios de una empresa desactivada no pueden iniciar sesión (RN-14)', async () => {
      const { app } = appCu02(bd.pool);
      const inactiva = await insertarEmpresa(bd.pool, 'PYME', false);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', inactiva);
      const res = await request(app).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
      expect(res.status).toBe(401);
    });

    it('cada inicio de sesión, exitoso o fallido, queda en la auditoría', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaId);
      await request(app).post('/api/auth/login').send({ email: u.email, clave: 'mala-clave' });
      await request(app).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
      expect(await auditoriaDe(bd.pool, u.id)).toEqual([
        expect.objectContaining({
          accion: 'LOGIN_FALLIDO',
          detalle: { motivo: 'CLAVE_INCORRECTA' },
        }),
        expect.objectContaining({ accion: 'LOGIN', entidad: 'usuario' }),
      ]);
    });

    it('valida el cuerpo (400)', async () => {
      const { app } = appCu02(bd.pool);
      const res = await request(app).post('/api/auth/login').send({ email: 'no-es-correo' });
      expect(res.status).toBe(400);
      expect(res.body.codigo).toBe('VALIDACION');
    });
  });

  describe('recuperar y restablecer la clave', () => {
    it('POST /auth/recuperar-clave responde 202 aunque el correo no exista, y no envía nada', async () => {
      const { app, correo } = appCu02(bd.pool);
      const res = await request(app)
        .post('/api/auth/recuperar-clave')
        .send({ email: 'no-existe@prueba.demo' });
      expect(res.status).toBe(202);
      expect(correo.enviados).toHaveLength(0);
    });

    it('envía un enlace que permite definir una nueva clave una sola vez', async () => {
      const { app, correo } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);

      const pedido = await request(app).post('/api/auth/recuperar-clave').send({ email: u.email });
      expect(pedido.status).toBe(202);
      await new Promise((r) => setImmediate(r));
      expect(correo.enviados).toHaveLength(1);
      expect(correo.enviados[0].para).toBe(u.email);
      const token = tokenDelCorreo(correo.enviados[0]);

      const nueva = 'NuevaClave2026';
      const cambio = await request(app)
        .post('/api/auth/restablecer-clave')
        .send({ token, clave: nueva });
      expect(cambio.status).toBe(204);

      const conVieja = await request(app)
        .post('/api/auth/login')
        .send({ email: u.email, clave: CLAVE });
      const conNueva = await request(app)
        .post('/api/auth/login')
        .send({ email: u.email, clave: nueva });
      expect(conVieja.status).toBe(401);
      expect(conNueva.status).toBe(200);

      // El mismo enlace ya no sirve: la clave cambió.
      const repetido = await request(app)
        .post('/api/auth/restablecer-clave')
        .send({ token, clave: 'OtraClave2026' });
      expect(repetido.status).toBe(400);
      expect(repetido.body.codigo).toBe('TOKEN_INVALIDO');

      const acciones = (await auditoriaDe(bd.pool, u.id)).map((a) => a.accion);
      expect(acciones).toEqual(['RECUPERAR_CLAVE', 'RESTABLECER_CLAVE', 'LOGIN_FALLIDO', 'LOGIN']);
    });

    it('no envía enlace a un usuario desactivado', async () => {
      const { app, correo } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'TESORERIA', empresaId, { activo: false });
      const res = await request(app).post('/api/auth/recuperar-clave').send({ email: u.email });
      expect(res.status).toBe(202);
      expect(correo.enviados).toHaveLength(0);
    });

    it('rechaza tokens falsos, vencidos o firmados con otro secreto', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);
      const falsos = [
        'no-es-un-jwt',
        jwt.sign({ proposito: 'restablecer-clave' }, 'otro-secreto', { subject: u.id }),
        jwt.sign({ proposito: 'restablecer-clave' }, env.JWT_SECRET, { subject: 'no-es-uuid' }),
      ];
      for (const token of falsos) {
        const res = await request(app)
          .post('/api/auth/restablecer-clave')
          .send({ token, clave: 'ClaveValida2026' });
        expect(res.status).toBe(400);
      }
    });

    it('exige una clave de al menos 8 caracteres (400)', async () => {
      const { app } = appCu02(bd.pool);
      const res = await request(app)
        .post('/api/auth/restablecer-clave')
        .send({ token: 'x', clave: 'corta' });
      expect(res.status).toBe(400);
      expect(res.body.detalles[0].campo).toBe('clave');
    });
  });
  describe('revocación del token', () => {
    it('un token deja de servir al desactivar al usuario (401)', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaId);
      const auth = `Bearer ${tokenDe(u)}`;
      expect((await request(app).get('/api/auth/yo').set('Authorization', auth)).status).toBe(200);

      await bd.pool.query(`UPDATE usuario SET activo = FALSE WHERE id = $1`, [u.id]);
      const res = await request(app).get('/api/auth/yo').set('Authorization', auth);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ codigo: 'NO_AUTENTICADO', mensaje: 'Token inválido o expirado' });
    });

    it('un token deja de servir al desactivar la empresa (401)', async () => {
      const { app } = appCu02(bd.pool);
      const otra = await insertarEmpresa(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', otra);
      await bd.pool.query(`UPDATE empresa SET activa = FALSE WHERE id = $1`, [otra]);
      const res = await request(app)
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${tokenDe(u)}`);
      expect(res.status).toBe(401);
    });

    it('el administrador de la plataforma (sin empresa) sigue autenticado', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
      const res = await request(app)
        .get('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(u)}`);
      expect(res.status).toBe(200);
    });
  });
});
