/**
 * Pruebas de la API de empleados sobre PostgreSQL: alta, cédula única por empresa, listado con
 * filtros, modificación, desactivación, aislamiento entre empresas y permisos por rol.
 *
 * Diagramas: componentes (33), empleados/pruebas (src > modules > empleados).
 */
import request from 'supertest';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  type BdTemporal,
  type UsuarioPrueba,
} from '../../../../tests/ayudantes-bd';
import { appCu03 } from './ayudantes';

/**
 * CU-03 Empleados sobre PostgreSQL (RF-EML-01 a RF-EML-04, RN-13, RN-14): pruebas de la API
 * de caja negra, con CU-01, CU-02 y CU-03 reales (`appCu03`).
 */
describirConBd('CU-03 empleados (PostgreSQL)', () => {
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

  // La app se crea una sola vez y se reutiliza (la primera vez que se pide).
  let api: ReturnType<typeof appCu03>['app'];
  const app = () => (api ??= appCu03(bd.pool).app);
  /** Encabezado Authorization con el token de prueba del usuario. */
  const auth = (u: UsuarioPrueba) => `Bearer ${tokenDe(u)}`;
  /** Cuerpo válido de alta; `over` reemplaza campos concretos. */
  const nuevo = (over: Record<string, unknown> = {}) => ({
    cedula: 'V-20111222',
    nombre: 'Ana Pérez',
    area: 'Operaciones',
    cargo: 'Analista',
    salarioIntegral: '400.00',
    fechaIngreso: '2023-01-16',
    ...over,
  });

  /** POST /api/empleados como el usuario dado. */
  const registrar = (u: UsuarioPrueba, cuerpo: Record<string, unknown>) =>
    request(app()).post('/api/empleados').set('Authorization', auth(u)).send(cuerpo);

  it('RRHH registra un empleado y recibe el tipo Empleado completo (UC-03.1)', async () => {
    const res = await registrar(rrhhA, nuevo({ cedula: 'v-30111222' }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      empresaId: empresaA,
      cedula: 'V-30111222', // se normaliza a mayúsculas
      nombre: 'Ana Pérez',
      area: 'Operaciones',
      cargo: 'Analista',
      salarioIntegral: '400.00',
      fechaIngreso: '2023-01-16',
      activo: true,
    });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('la cédula es única por empresa: repetida → 409; la misma en otra empresa → 201', async () => {
    const cedula = 'V-40111222';
    expect((await registrar(rrhhA, nuevo({ cedula }))).status).toBe(201);

    const repetida = await registrar(rrhhA, nuevo({ cedula }));
    expect(repetida.status).toBe(409);
    expect(repetida.body.codigo).toBe('DUPLICADO');

    // La misma cédula sí puede existir en la empresa B (aislamiento por empresa).
    expect((await registrar(rrhhB, nuevo({ cedula }))).status).toBe(201);
  });

  it.each([
    ['cédula inválida', nuevo({ cedula: 'X-123' })],
    ['salario mal formado', nuevo({ salarioIntegral: '400' })],
    ['salario cero', nuevo({ salarioIntegral: '0.00' })],
    ['fecha inválida', nuevo({ fechaIngreso: '16/01/2023' })],
    ['nombre vacío', nuevo({ nombre: '  ' })],
  ])('rechaza %s con 400 de validación', async (_caso, cuerpo) => {
    const res = await registrar(rrhhA, cuerpo);
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('VALIDACION');
  });

  it('lista paginado, busca por cédula o nombre y filtra por área', async () => {
    const empresa = await insertarEmpresa(bd.pool);
    const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresa);
    const alta = (cuerpo: Record<string, unknown>) => registrar(rrhh, cuerpo);
    await alta(nuevo({ cedula: 'V-10000001', nombre: 'Marta Ríos', area: 'Ventas' }));
    await alta(nuevo({ cedula: 'V-10000002', nombre: 'Marta Soto', area: 'Operaciones' }));
    await alta(nuevo({ cedula: 'V-10000003', nombre: 'Jorge Lima', area: 'Ventas' }));

    const pagina = await request(app())
      .get('/api/empleados?tamanoPagina=2')
      .set('Authorization', auth(rrhh));
    expect(pagina.status).toBe(200);
    expect(pagina.body.total).toBe(3);
    expect(pagina.body.datos).toHaveLength(2);
    expect(pagina.body.tamanoPagina).toBe(2);

    const porNombre = await request(app())
      .get('/api/empleados?buscar=Marta')
      .set('Authorization', auth(rrhh));
    expect(porNombre.body.datos.map((e: { nombre: string }) => e.nombre).sort()).toEqual([
      'Marta Ríos',
      'Marta Soto',
    ]);

    const porCedula = await request(app())
      .get('/api/empleados?buscar=10000003')
      .set('Authorization', auth(rrhh));
    expect(porCedula.body.datos).toHaveLength(1);
    expect(porCedula.body.datos[0].nombre).toBe('Jorge Lima');

    const porArea = await request(app())
      .get('/api/empleados?area=Ventas')
      .set('Authorization', auth(rrhh));
    expect(porArea.body.datos.map((e: { area: string }) => e.area)).toEqual(['Ventas', 'Ventas']);
  });

  it('modifica los datos editables (RF-EML-03)', async () => {
    const creado = (await registrar(rrhhA, nuevo({ cedula: 'V-50111222' }))).body;
    const res = await request(app())
      .put(`/api/empleados/${creado.id}`)
      .set('Authorization', auth(rrhhA))
      .send({ area: 'Finanzas', salarioIntegral: '550.00' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ area: 'Finanzas', salarioIntegral: '550.00' });
    // Lo no enviado se conserva.
    expect(res.body.nombre).toBe('Ana Pérez');
  });

  it('desactivar es borrado lógico (RN-14): 204, sigue consultable y se filtra por activo', async () => {
    const creado = (await registrar(rrhhA, nuevo({ cedula: 'V-60111222' }))).body;

    await request(app())
      .delete(`/api/empleados/${creado.id}`)
      .set('Authorization', auth(rrhhA))
      .expect(204);

    const obtenido = await request(app())
      .get(`/api/empleados/${creado.id}`)
      .set('Authorization', auth(rrhhA));
    expect(obtenido.status).toBe(200);
    expect(obtenido.body.activo).toBe(false);

    const inactivos = await request(app())
      .get('/api/empleados?activo=false')
      .set('Authorization', auth(rrhhA));
    expect(inactivos.body.datos.map((e: { id: string }) => e.id)).toContain(creado.id);
  });

  it('aislamiento entre empresas (RN-13): RRHH de A no toca empleados de B', async () => {
    const empleadoB = (await registrar(rrhhB, nuevo({ cedula: 'V-70111222' }))).body;
    const comoA = auth(rrhhA);

    // No aparece en el listado de A (A siempre consulta su propia empresa).
    const lista = await request(app()).get('/api/empleados').set('Authorization', comoA);
    expect(lista.body.datos.map((e: { id: string }) => e.id)).not.toContain(empleadoB.id);

    // Consultar, modificar o desactivar un empleado de B desde A → 403 (sección 9.1, caso "Aislamiento").
    expect(
      (await request(app()).get(`/api/empleados/${empleadoB.id}`).set('Authorization', comoA))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app())
          .put(`/api/empleados/${empleadoB.id}`)
          .set('Authorization', comoA)
          .send({ area: 'X' })
      ).status,
    ).toBe(403);
    expect(
      (await request(app()).delete(`/api/empleados/${empleadoB.id}`).set('Authorization', comoA))
        .status,
    ).toBe(403);
  });

  it('el empleado solo consulta su propio registro (RF-EML-04)', async () => {
    const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', empresaA);
    const otro = (await registrar(rrhhA, nuevo({ cedula: 'V-80111222' }))).body;

    const propio = await request(app())
      .get(`/api/empleados/${empleado.empleadoId}`)
      .set('Authorization', auth(empleado));
    expect(propio.status).toBe(200);
    expect(propio.body.id).toBe(empleado.empleadoId);

    const ajeno = await request(app())
      .get(`/api/empleados/${otro.id}`)
      .set('Authorization', auth(empleado));
    expect(ajeno.status).toBe(403);

    // El empleado no puede listar ni registrar.
    expect(
      (await request(app()).get('/api/empleados').set('Authorization', auth(empleado))).status,
    ).toBe(403);
    expect((await registrar(empleado, nuevo({ cedula: 'V-80111999' }))).status).toBe(403);
  });

  it('Tesorería y Finanzas no gestionan empleados (403)', async () => {
    for (const rol of ['TESORERIA', 'FINANZAS'] as const) {
      const u = await insertarUsuario(bd.pool, rol, empresaA);
      expect(
        (await request(app()).get('/api/empleados').set('Authorization', auth(u))).status,
      ).toBe(403);
    }
  });

  it('un id mal formado se trata como inexistente (404), no como error del servidor', async () => {
    const res = await request(app())
      .get('/api/empleados/no-es-uuid')
      .set('Authorization', auth(rrhhA));
    expect(res.status).toBe(404);
  });
});
