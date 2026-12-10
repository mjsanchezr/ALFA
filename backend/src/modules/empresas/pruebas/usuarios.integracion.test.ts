// Pruebas de integración (PostgreSQL temporal) de usuarios y roles de una empresa: creación con
// Qué prueba: shared/src/index.ts, backend/src/dependencias.ts,
//   backend/src/modules/empleados/index.ts.
// Diagramas: componentes (33), empresas/pruebas (src > modules > empresas).
// correo de activación, cambios de rol, desactivación, regla del último administrador y aislamiento por empresa.
import request from 'supertest';
import type { Pool } from 'pg';
import type { Empleado } from '@alfa/shared';
import { crearDependencias } from '../../../dependencias';
import { ServicioEmpleadosMock } from '../../empleados';
import {
  appCu02,
  CLAVE,
  correoFalso,
  crearBdTemporal,
  describirConBd,
  insertarEmpleado,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  type BdTemporal,
  type UsuarioPrueba,
} from '../../../../tests/ayudantes-bd';

/** CU-03 aún usa su mock: aquí se reemplaza obtenerEmpleado por una lectura de la base temporal. */
function empleadosDesdeBd(pool: Pool) {
  const empleados = new ServicioEmpleadosMock();
  empleados.obtenerEmpleado = async (empresaId: string, empleadoId: string) => {
    const { rows } = await pool.query(`SELECT id FROM empleado WHERE id = $1 AND empresa_id = $2`, [
      empleadoId,
      empresaId,
    ]);
    return rows[0] ? ({ id: rows[0].id, empresaId } as Empleado) : null;
  };
  return crearDependencias({ empleados });
}

/** Issue #11 — Usuarios y roles de la empresa (RF-EMR-03, RN-13). */
describirConBd('CU-02 usuarios y roles (PostgreSQL)', () => {
  let bd: BdTemporal;
  let empresaA: string;
  let empresaB: string;
  let rrhhA: UsuarioPrueba;
  let rrhhB: UsuarioPrueba;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    empresaA = await insertarEmpresa(bd.pool);
    empresaB = await insertarEmpresa(bd.pool, 'PYME');
    rrhhA = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaA);
    rrhhB = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaB);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  // Cada prueba arma su propia app con correo falso y empleados leídos de la base temporal.
  const app = () => appCu02(bd.pool, correoFalso(), empleadosDesdeBd(bd.pool));
  // URL base de los usuarios de una empresa.
  const ruta = (empresa: string) => `/api/empresas/${empresa}/usuarios`;

  it('RRHH crea usuarios de Tesorería, Finanzas y empleados; cada uno recibe su correo', async () => {
    const { app: a, correo } = app();
    const empleadoId = await insertarEmpleado(bd.pool, empresaA);
    const nuevos = [
      { email: 'Tesoreria.Nueva@prueba.demo', rol: 'TESORERIA' },
      { email: 'finanzas.nueva@prueba.demo', rol: 'FINANZAS' },
      { email: 'empleado.nuevo@prueba.demo', rol: 'EMPLEADO', empleadoId },
    ];
    for (const n of nuevos) {
      const res = await request(a)
        .post(ruta(empresaA))
        .set('Authorization', `Bearer ${tokenDe(rrhhA)}`)
        .send(n);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        email: n.email.toLowerCase(),
        rol: n.rol,
        empresaId: empresaA,
        empleadoId: n.empleadoId ?? null,
        activo: true,
      });
    }
    await new Promise((r) => setImmediate(r));
    expect(correo.enviados.map((c) => c.para)).toEqual(nuevos.map((n) => n.email.toLowerCase()));
  });

  it('lista los usuarios de la propia empresa, paginados y filtrados por rol', async () => {
    const { app: a } = app();
    const res = await request(a)
      .get(`${ruta(empresaA)}?rol=ADMIN_RRHH`)
      .set('Authorization', `Bearer ${tokenDe(rrhhA)}`);
    expect(res.status).toBe(200);
    expect(res.body.datos.every((u: { rol: string }) => u.rol === 'ADMIN_RRHH')).toBe(true);
    expect(res.body.datos.map((u: { id: string }) => u.id)).toContain(rrhhA.id);
    expect(res.body.datos.map((u: { id: string }) => u.id)).not.toContain(rrhhB.id);
    expect(JSON.stringify(res.body)).not.toContain('hash');
  });

  it('RRHH de la empresa A no ve, crea ni modifica usuarios de la B (403)', async () => {
    const { app: a } = app();
    const auth = `Bearer ${tokenDe(rrhhA)}`;
    const ver = await request(a).get(ruta(empresaB)).set('Authorization', auth);
    const crear = await request(a)
      .post(ruta(empresaB))
      .set('Authorization', auth)
      .send({ email: 'intruso@prueba.demo', rol: 'TESORERIA' });
    const modificar = await request(a)
      .put(`${ruta(empresaB)}/${rrhhB.id}`)
      .set('Authorization', auth)
      .send({ activo: false });
    expect([ver.status, crear.status, modificar.status]).toEqual([403, 403, 403]);

    // Tampoco sirve usar la ruta de su empresa con el id de un usuario de la B.
    const cruzado = await request(a)
      .put(`${ruta(empresaA)}/${rrhhB.id}`)
      .set('Authorization', auth)
      .send({ activo: false });
    expect(cruzado.status).toBe(404);
  });

  it('correo duplicado → 409', async () => {
    const { app: a } = app();
    const res = await request(a)
      .post(ruta(empresaA))
      .set('Authorization', `Bearer ${tokenDe(rrhhA)}`)
      .send({ email: rrhhB.email.toUpperCase(), rol: 'FINANZAS' });
    expect(res.status).toBe(409);
    expect(res.body.codigo).toBe('DUPLICADO');
  });

  it.each([
    ['rol de plataforma', { email: 'p@prueba.demo', rol: 'ADMIN_PLATAFORMA' }, 'VALIDACION'],
    ['empleado sin vínculo', { email: 'e@prueba.demo', rol: 'EMPLEADO' }, 'EMPLEADO_REQUERIDO'],
    [
      'empleado de otra empresa',
      { email: 'o@prueba.demo', rol: 'EMPLEADO', empleadoId: 'EMPLEADO_B' },
      'EMPLEADO_INVALIDO',
    ],
  ])('rechaza %s (400)', async (_caso, cuerpo, codigo) => {
    const { app: a } = app();
    const datos = { ...cuerpo } as Record<string, string>;
    if (datos.empleadoId === 'EMPLEADO_B')
      datos.empleadoId = await insertarEmpleado(bd.pool, empresaB);
    const res = await request(a)
      .post(ruta(empresaA))
      .set('Authorization', `Bearer ${tokenDe(rrhhA)}`)
      .send(datos);
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe(codigo);
  });

  it('cambia el rol y desactivar impide iniciar sesión', async () => {
    const { app: a } = app();
    const u = await insertarUsuario(bd.pool, 'TESORERIA', empresaA);
    const auth = `Bearer ${tokenDe(rrhhA)}`;

    const cambio = await request(a)
      .put(`${ruta(empresaA)}/${u.id}`)
      .set('Authorization', auth)
      .send({ rol: 'FINANZAS' });
    expect(cambio.status).toBe(200);
    expect(cambio.body.rol).toBe('FINANZAS');

    const antes = await request(a).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
    expect(antes.status).toBe(200);

    await request(a)
      .delete(`${ruta(empresaA)}/${u.id}`)
      .set('Authorization', auth)
      .expect(204);
    const despues = await request(a).post('/api/auth/login').send({ email: u.email, clave: CLAVE });
    expect(despues.status).toBe(401);

    const audit = await bd.pool.query(
      `SELECT accion FROM registro_auditoria WHERE entidad = 'usuario' AND entidad_id = $1 AND usuario_id = $2 ORDER BY id`,
      [u.id, rrhhA.id],
    );
    expect(audit.rows.map((r) => r.accion)).toEqual(['USUARIO_MODIFICADO', 'USUARIO_DESACTIVADO']);
  });

  it('no permite dar el rol Empleado a quien no está vinculado a un empleado', async () => {
    const { app: a } = app();
    const u = await insertarUsuario(bd.pool, 'FINANZAS', empresaA);
    const res = await request(a)
      .put(`${ruta(empresaA)}/${u.id}`)
      .set('Authorization', `Bearer ${tokenDe(rrhhA)}`)
      .send({ rol: 'EMPLEADO' });
    expect(res.status).toBe(400);
  });

  it('la empresa nunca queda sin un Administrador de RRHH activo (409)', async () => {
    const { app: a } = app();
    const empresa = await insertarEmpresa(bd.pool);
    const unico = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresa);
    const auth = `Bearer ${tokenDe(unico)}`;

    const res = await request(a)
      .delete(`${ruta(empresa)}/${unico.id}`)
      .set('Authorization', auth);
    expect(res.status).toBe(409);
    expect(res.body.codigo).toBe('ULTIMO_ADMIN_RRHH');

    // Con un segundo administrador sí se puede.
    const otro = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresa);
    await request(a)
      .put(`${ruta(empresa)}/${unico.id}`)
      .set('Authorization', `Bearer ${tokenDe(otro)}`)
      .send({ rol: 'TESORERIA' })
      .expect(200);
  });

  it('el administrador de la plataforma gestiona usuarios de cualquier empresa', async () => {
    const { app: a } = app();
    const plataforma = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
    const res = await request(a)
      .post(ruta(empresaB))
      .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
      .send({ email: 'segundo.rrhh@prueba.demo', rol: 'ADMIN_RRHH' });
    expect(res.status).toBe(201);
  });

  it('empleados, Tesorería y Finanzas no gestionan usuarios (403)', async () => {
    const { app: a } = app();
    for (const rol of ['EMPLEADO', 'TESORERIA', 'FINANZAS'] as const) {
      const u = await insertarUsuario(bd.pool, rol, empresaA);
      const res = await request(a)
        .get(ruta(empresaA))
        .set('Authorization', `Bearer ${tokenDe(u)}`);
      expect(res.status).toBe(403);
    }
  });

  it('no crea usuarios en una empresa desactivada', async () => {
    const { app: a } = app();
    const inactiva = await insertarEmpresa(bd.pool, 'GRANDE', false);
    const plataforma = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
    const res = await request(a)
      .post(ruta(inactiva))
      .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
      .send({ email: 'x.inactiva@prueba.demo', rol: 'TESORERIA' });
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('EMPRESA_INACTIVA');
  });
});
