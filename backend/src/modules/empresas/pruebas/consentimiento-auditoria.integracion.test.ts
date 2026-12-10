// Pruebas de integración (PostgreSQL temporal) del consentimiento de datos, del registro de
// Qué prueba: shared/src/index.ts, backend/src/modules/empresas/index.ts.
// Diagramas: componentes (33), empresas/pruebas (src > modules > empresas).
// auditoría inmutable y del contrato `ServicioEmpresasPg` que consumen los demás módulos.
import request from 'supertest';
import { VERSION_POLITICA_DATOS } from '@alfa/shared';
import { ServicioEmpresasPg } from '..';
import {
  appCu02,
  auditoriaDe,
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

/** Issue #12 — Consentimiento de datos y auditoría (RF-EMR-05, RF-EMR-06, RNF-09). */
describirConBd('CU-02 consentimiento y auditoría (PostgreSQL)', () => {
  let bd: BdTemporal;
  let empresaId: string;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    empresaId = await insertarEmpresa(bd.pool);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  describe('POST /auth/consentimiento y GET /auth/yo', () => {
    it('el empleado empieza sin consentimiento y, al aceptarlo, /yo lo indica', async () => {
      const { app } = appCu02(bd.pool);
      const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);
      const auth = `Bearer ${tokenDe(empleado)}`;

      const antes = await request(app).get('/api/auth/yo').set('Authorization', auth);
      expect(antes.status).toBe(200);
      expect(antes.body).toEqual({
        id: empleado.id,
        empresaId,
        empleadoId: empleado.empleadoId,
        email: empleado.email,
        rol: 'EMPLEADO',
        activo: true,
        consentimientoAceptado: false,
      });

      const aceptar = await request(app)
        .post('/api/auth/consentimiento')
        .set('Authorization', auth)
        .send({ versionPolitica: VERSION_POLITICA_DATOS });
      expect(aceptar.status).toBe(201);

      const despues = await request(app).get('/api/auth/yo').set('Authorization', auth);
      expect(despues.body.consentimientoAceptado).toBe(true);

      const fila = await bd.pool.query(
        `SELECT version_politica, fecha_aceptacion FROM consentimiento WHERE usuario_id = $1`,
        [empleado.id],
      );
      expect(fila.rows).toHaveLength(1);
      expect(fila.rows[0].version_politica).toBe(VERSION_POLITICA_DATOS);
      expect(fila.rows[0].fecha_aceptacion).toBeInstanceOf(Date);
    });

    it('aceptar dos veces no duplica el registro ni la auditoría', async () => {
      const { app } = appCu02(bd.pool);
      const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);
      for (let i = 0; i < 2; i++) {
        await request(app)
          .post('/api/auth/consentimiento')
          .set('Authorization', `Bearer ${tokenDe(empleado)}`)
          .send({ versionPolitica: VERSION_POLITICA_DATOS })
          .expect(201);
      }
      expect(await auditoriaDe(bd.pool, empleado.id)).toEqual([
        expect.objectContaining({ accion: 'CONSENTIMIENTO', entidad: 'consentimiento' }),
      ]);
    });

    it('rechaza una versión de la política que no es la vigente (400)', async () => {
      const { app } = appCu02(bd.pool);
      const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', empresaId);
      const res = await request(app)
        .post('/api/auth/consentimiento')
        .set('Authorization', `Bearer ${tokenDe(empleado)}`)
        .send({ versionPolitica: '0.9' });
      expect(res.status).toBe(400);
      expect(res.body.codigo).toBe('VERSION_POLITICA');
    });

    it('solo el empleado registra consentimiento; a los demás /yo no se lo exige', async () => {
      const { app } = appCu02(bd.pool);
      const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaId);
      const auth = `Bearer ${tokenDe(rrhh)}`;
      const post = await request(app)
        .post('/api/auth/consentimiento')
        .set('Authorization', auth)
        .send({ versionPolitica: VERSION_POLITICA_DATOS });
      expect(post.status).toBe(403);
      const yo = await request(app).get('/api/auth/yo').set('Authorization', auth);
      expect(yo.body.consentimientoAceptado).toBe(true);
    });

    it('/yo rechaza el token de un usuario desactivado (401)', async () => {
      const { app } = appCu02(bd.pool);
      const u = await insertarUsuario(bd.pool, 'TESORERIA', empresaId, { activo: false });
      const res = await request(app)
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${tokenDe(u)}`);
      expect(res.status).toBe(401);
    });
  });

  describe('contrato ServicioEmpresasPg (lo que consumen CU-01, CU-03 y CU-04)', () => {
    it('registrarAuditoria escribe en registro_auditoria, que no se puede modificar ni borrar', async () => {
      const servicio = new ServicioEmpresasPg(bd.pool);
      const u = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaId);
      await servicio.registrarAuditoria({
        empresaId,
        usuarioId: u.id,
        accion: 'CAMBIO_ESTADO',
        entidad: 'solicitud_anticipo',
        entidadId: 'abc',
        detalle: { de: 'EN_REVISION', a: 'APROBADA' },
      });
      const { rows } = await bd.pool.query(
        `SELECT id, accion, entidad_id, detalle FROM registro_auditoria WHERE usuario_id = $1`,
        [u.id],
      );
      expect(rows).toEqual([
        expect.objectContaining({
          accion: 'CAMBIO_ESTADO',
          entidad_id: 'abc',
          detalle: { de: 'EN_REVISION', a: 'APROBADA' },
        }),
      ]);
      await expect(
        bd.pool.query(`UPDATE registro_auditoria SET accion = 'X' WHERE id = $1`, [rows[0].id]),
      ).rejects.toThrow(/inmutable/);
      await expect(
        bd.pool.query(`DELETE FROM registro_auditoria WHERE id = $1`, [rows[0].id]),
      ).rejects.toThrow(/inmutable/);
    });

    it('entrega empresa, tipo, reglas y usuarios solo de la empresa pedida (RN-13)', async () => {
      const { app } = appCu02(bd.pool);
      const plataforma = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
      const alta = await request(app)
        .post('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send({
          nombre: 'Contrato C.A.',
          rif: `J-${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}-5`,
          perfil: 'PYME',
          adminRrhh: { email: `rrhh.contrato.${Date.now()}@prueba.demo` },
        });
      const id = alta.body.id as string;
      const otra = await insertarEmpresa(bd.pool);
      const servicio = new ServicioEmpresasPg(bd.pool);

      expect(await servicio.obtenerEmpresa(id)).toMatchObject({ perfil: 'PYME' });
      expect(await servicio.obtenerEmpresa('no-es-uuid')).toBeNull();

      const tipos = await bd.pool.query<{ id: string }>(
        `SELECT id FROM tipo_anticipo WHERE empresa_id = $1`,
        [id],
      );
      const tipoId = tipos.rows[0].id;
      expect(await servicio.obtenerTipoAnticipo(id, tipoId)).toMatchObject({
        codigo: 'PRESTACIONES',
        soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
      });
      expect(await servicio.obtenerTipoAnticipo(otra, tipoId)).toBeNull();

      const reglas = await servicio.listarReglas(id, 'solicitud_aprobada');
      expect(new Set(reglas.map((r) => r.rolDestinatario))).toEqual(
        new Set(['TESORERIA', 'FINANZAS', 'EMPLEADO_SOLICITANTE']),
      );
      expect(await servicio.listarReglas(otra, 'solicitud_aprobada')).toEqual([]);

      const rrhh = await servicio.listarUsuariosPorRol(id, 'ADMIN_RRHH');
      expect(rrhh).toHaveLength(1);
      expect(await servicio.listarUsuariosPorRol(otra, 'ADMIN_RRHH')).toEqual([]);
    });

    it('listarUsuariosPorRol omite a los desactivados; obtenerUsuarioDeEmpleado y tieneConsentimiento', async () => {
      const servicio = new ServicioEmpresasPg(bd.pool);
      const empresa = await insertarEmpresa(bd.pool);
      const activo = await insertarUsuario(bd.pool, 'TESORERIA', empresa);
      await insertarUsuario(bd.pool, 'TESORERIA', empresa, { activo: false });
      expect((await servicio.listarUsuariosPorRol(empresa, 'TESORERIA')).map((u) => u.id)).toEqual([
        activo.id,
      ]);

      const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', empresa);
      expect(await servicio.obtenerUsuarioDeEmpleado(empresa, empleado.empleadoId!)).toMatchObject({
        id: empleado.id,
      });
      expect(await servicio.obtenerUsuarioDeEmpleado(empresaId, empleado.empleadoId!)).toBeNull();

      expect(await servicio.tieneConsentimiento(empleado.id)).toBe(false);
      await bd.pool.query(
        `INSERT INTO consentimiento (usuario_id, version_politica) VALUES ($1, $2)`,
        [empleado.id, VERSION_POLITICA_DATOS],
      );
      expect(await servicio.tieneConsentimiento(empleado.id)).toBe(true);
    });
  });
});
