import type { Pool } from 'pg';
import request from 'supertest';
import type { Empleado } from '@alfa/shared';
import { ServicioEmpresasPg, type ServicioEmpresas } from '../../src/modules/empresas';
import { nuevoEmpleado, prepararEmpresa, type EmpresaPrueba } from './cu01-ayudantes';
import {
  crearBdTemporal,
  describirConBd,
  insertarUsuario,
  type BdTemporal,
  type UsuarioPrueba,
} from './cu02-ayudantes';
import {
  appCu03,
  congelarFecha,
  crearEmpleado,
  descongelarFecha,
  filasDeSaldo,
  GARANTIA_1000,
} from './cu03-ayudantes';

const ID_INEXISTENTE = '99999999-9999-4999-8999-999999999999';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Issue #13 — Registrar, modificar, desactivar y consultar empleados (UC-03.1, RF-EML-01 y
 * RF-EML-04) contra PostgreSQL real, con CU-01 y CU-02 reales. "Hoy" es 30-sep-2026.
 */
describirConBd('CU-03 gestión de empleados (PostgreSQL)', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let a: EmpresaPrueba;
  let b: EmpresaPrueba;
  let ctx: ReturnType<typeof appCu03>;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    a = await prepararEmpresa(pool);
    b = await prepararEmpresa(pool);
    congelarFecha();
    ctx = appCu03(pool);
  }, 60_000);

  afterAll(async () => {
    descongelarFecha();
    await bd?.cerrar();
  });

  // ---------------------------------------------------------------------------------------
  // Ayudantes de esta suite
  // ---------------------------------------------------------------------------------------

  let secuencia = 20_000_000;
  const cedulaNueva = () => `V-${secuencia++}`;

  /** Cuerpo válido de un alta: salario 500,00 y 12 meses → garantía 1.000,00 y tope 750,00. */
  const datosNuevos = (extra: Record<string, unknown> = {}) => ({
    cedula: cedulaNueva(),
    nombre: 'Luisa Rojas',
    area: 'Finanzas',
    cargo: 'Contadora',
    salarioIntegral: GARANTIA_1000.salario,
    fechaIngreso: GARANTIA_1000.fechaIngreso,
    ...extra,
  });

  /** Registra por la API y devuelve el empleado creado. */
  async function registrar(rrhh: UsuarioPrueba, extra: Record<string, unknown> = {}) {
    const r = await ctx.como(rrhh).post('/empleados', datosNuevos(extra));
    expect(r.status).toBe(201);
    return r.body as Empleado;
  }

  /** Empleado insertado directo por SQL (con cédula aleatoria) en la empresa de la prueba. */
  const crearEmpleadoDe = (
    empresa: EmpresaPrueba,
    datos: Parameters<typeof crearEmpleado>[2] = {},
  ) => crearEmpleado(pool, empresa.id, datos);

  async function filaDeEmpleado(id: string) {
    const { rows } = await pool.query<{
      empresa_id: string;
      cedula: string;
      nombre: string;
      area: string;
      cargo: string;
      salario_integral: string;
      fecha_ingreso: string;
      activo: boolean;
    }>(
      `SELECT empresa_id, cedula, nombre, area, cargo, salario_integral,
              to_char(fecha_ingreso, 'YYYY-MM-DD') AS fecha_ingreso, activo
         FROM empleado WHERE id = $1`,
      [id],
    );
    return rows[0];
  }

  const totalDeEmpleados = async (empresaId: string) =>
    Number(
      (
        await pool.query<{ n: string }>(
          'SELECT count(*) AS n FROM empleado WHERE empresa_id = $1',
          [empresaId],
        )
      ).rows[0].n,
    );

  const contar = async (tabla: 'saldo_disponible' | 'registro_auditoria', empresaId: string) =>
    Number(
      (
        await pool.query<{ n: string }>(
          `SELECT count(*) AS n FROM ${tabla} WHERE empresa_id = $1`,
          [empresaId],
        )
      ).rows[0].n,
    );

  async function auditoriaDelEmpleado(id: string) {
    const { rows } = await pool.query<{
      accion: string;
      empresa_id: string;
      usuario_id: string;
      entidad: string;
      detalle: Record<string, unknown> | null;
    }>(
      `SELECT accion, empresa_id, usuario_id, entidad, detalle FROM registro_auditoria
        WHERE entidad = 'empleado' AND entidad_id = $1 ORDER BY id`,
      [id],
    );
    return rows;
  }

  /** La API con un CU-02 cuya auditoría no responde: todo cambio debe revertirse. */
  function appConAuditoriaCaida() {
    const reales = new ServicioEmpresasPg(pool);
    const sinAuditoria = Object.assign(Object.create(reales) as ServicioEmpresas, {
      registrarAuditoria: async () => {
        throw new Error('la auditoría no responde');
      },
    });
    return appCu03(pool, () => new Date(), sinAuditoria);
  }

  // ---------------------------------------------------------------------------------------
  // POST /empleados
  // ---------------------------------------------------------------------------------------

  describe('POST /empleados (alta)', () => {
    it('RRHH registra: 201 con la forma exacta del OpenAPI (montos y fechas como texto)', async () => {
      const cuerpo = datosNuevos({ cedula: 'V-30111222', nombre: 'Ana Pérez' });
      const r = await ctx.como(a.rrhh).post('/empleados', cuerpo);
      expect(r.status).toBe(201);
      expect(r.body).toEqual({
        id: expect.stringMatching(UUID),
        empresaId: a.id,
        cedula: 'V-30111222',
        nombre: 'Ana Pérez',
        area: 'Finanzas',
        cargo: 'Contadora',
        salarioIntegral: '500.00',
        fechaIngreso: '2025-09-30',
        activo: true,
      });
      expect(typeof r.body.salarioIntegral).toBe('string');
      expect(await filaDeEmpleado(r.body.id)).toEqual({
        empresa_id: a.id,
        cedula: 'V-30111222',
        nombre: 'Ana Pérez',
        area: 'Finanzas',
        cargo: 'Contadora',
        salario_integral: '500.00',
        fecha_ingreso: '2025-09-30',
        activo: true,
      });
    });

    it('queda consultable por RRHH con los mismos datos', async () => {
      const creado = await registrar(a.rrhh, { nombre: 'Marta Díaz' });
      const r = await ctx.como(a.rrhh).get(`/empleados/${creado.id}`);
      expect(r.status).toBe(200);
      expect(r.body).toEqual(creado);
    });

    it('calcula y guarda el saldo del tipo de prestaciones de la empresa (pagado y comprometido en cero)', async () => {
      const creado = await registrar(a.rrhh);
      expect(await filasDeSaldo(pool, creado.id)).toEqual([
        {
          tipo_id: a.tipoId,
          garantia_acumulada: '1000.00',
          tope: '750.00',
          monto_anticipado: '0.00',
          monto_comprometido: '0.00',
          monto_disponible: '750.00',
        },
      ]);
      // Lo mismo que muestra la API de saldos (UC-03.3, RF-EML-03).
      const saldos = await ctx.como(a.rrhh).get(`/empleados/${creado.id}/saldos`);
      expect(saldos.body).toEqual([
        expect.objectContaining({ tipoId: a.tipoId, tope: '750.00', montoDisponible: '750.00' }),
      ]);
    });

    it('el saldo usa el porcentaje de tope del tipo de la empresa', async () => {
      const c = await prepararEmpresa(pool);
      await pool.query('UPDATE tipo_anticipo SET tope_porcentaje = 50 WHERE id = $1', [c.tipoId]);
      const creado = await registrar(c.rrhh);
      expect((await filasDeSaldo(pool, creado.id))[0]).toMatchObject({
        garantia_acumulada: '1000.00',
        tope: '500.00',
        monto_disponible: '500.00',
      });
    });

    it('solo hay saldo de prestaciones: jornada extendida y viáticos no generan filas', async () => {
      const c = await prepararEmpresa(pool);
      await pool.query(
        `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre, tope_monto)
         VALUES ($1, 'JORNADA_EXTENDIDA', 'Jornada', 500), ($1, 'VIATICOS', 'Viáticos', NULL)`,
        [c.id],
      );
      const creado = await registrar(c.rrhh);
      expect((await filasDeSaldo(pool, creado.id)).map((f) => f.tipo_id)).toEqual([c.tipoId]);
    });

    it('si el tipo de prestaciones está inactivo, registra al empleado sin saldo', async () => {
      const c = await prepararEmpresa(pool);
      await pool.query('UPDATE tipo_anticipo SET activo = FALSE WHERE id = $1', [c.tipoId]);
      const creado = await registrar(c.rrhh);
      expect(await filasDeSaldo(pool, creado.id)).toEqual([]);
      expect((await auditoriaDelEmpleado(creado.id))[0].detalle).toEqual({ tiposConSaldo: [] });
    });

    it('un ingreso de hoy (menos de 3 meses) se registra con saldo en cero', async () => {
      const creado = await registrar(a.rrhh, { fechaIngreso: '2026-09-30' });
      expect((await filasDeSaldo(pool, creado.id))[0]).toMatchObject({
        garantia_acumulada: '0.00',
        tope: '0.00',
        monto_disponible: '0.00',
      });
    });

    it('escribe la auditoría EMPLEADO_REGISTRADO con la empresa, el usuario y el empleado, sin el salario', async () => {
      const creado = await registrar(a.rrhh, { salarioIntegral: '734.56' });
      const auditoria = await auditoriaDelEmpleado(creado.id);
      expect(auditoria).toEqual([
        {
          accion: 'EMPLEADO_REGISTRADO',
          empresa_id: a.id,
          usuario_id: a.rrhh.id,
          entidad: 'empleado',
          detalle: { tiposConSaldo: [a.tipoId] },
        },
      ]);
      expect(JSON.stringify(auditoria)).not.toContain('734.56');
    });

    it('la empresa sale solo del token: un empresaId en el cuerpo se ignora', async () => {
      const antesDeB = await totalDeEmpleados(b.id);
      const cuerpo = datosNuevos({ empresaId: b.id });
      const r = await ctx.como(a.rrhh).post('/empleados', cuerpo);
      expect(r.status).toBe(201);
      expect(r.body.empresaId).toBe(a.id);
      expect((await filaDeEmpleado(r.body.id)).empresa_id).toBe(a.id);
      expect(await totalDeEmpleados(b.id)).toBe(antesDeB);
    });

    it('recorta los textos y guarda la cédula en mayúsculas', async () => {
      const r = await ctx.como(a.rrhh).post('/empleados', {
        ...datosNuevos(),
        cedula: ' e-87654321 ',
        nombre: '  Pedro Gil ',
        area: ' Ventas ',
        cargo: ' Analista  ',
      });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({
        cedula: 'E-87654321',
        nombre: 'Pedro Gil',
        area: 'Ventas',
        cargo: 'Analista',
      });
    });

    it('acepta el borde de la fecha de ingreso: hoy sí; mañana no', async () => {
      expect(
        (await ctx.como(a.rrhh).post('/empleados', datosNuevos({ fechaIngreso: '2026-09-30' })))
          .status,
      ).toBe(201);
      const manana = await ctx
        .como(a.rrhh)
        .post('/empleados', datosNuevos({ fechaIngreso: '2026-10-01' }));
      expect(manana.status).toBe(400);
      expect(manana.body.detalles).toEqual([
        { campo: 'fechaIngreso', mensaje: 'La fecha de ingreso no puede ser posterior a hoy' },
      ]);
    });

    describe('validación campo por campo: 400 VALIDACION y no se guarda nada', () => {
      const largo = (n: number) => 'x'.repeat(n);
      const casos: [string, Record<string, unknown>, string][] = [
        ['cédula vacía', { cedula: '' }, 'cedula'],
        ['cédula con 5 dígitos', { cedula: 'V-12345' }, 'cedula'],
        ['cédula con 10 dígitos', { cedula: 'V-1234567890' }, 'cedula'],
        ['cédula con la letra J', { cedula: 'J-12345678' }, 'cedula'],
        ['cédula sin guion', { cedula: 'V12345678' }, 'cedula'],
        ['cédula que no es texto', { cedula: 12345678 }, 'cedula'],
        ['cédula nula', { cedula: null }, 'cedula'],
        ['nombre vacío', { nombre: '' }, 'nombre'],
        ['nombre de solo espacios', { nombre: '   ' }, 'nombre'],
        ['nombre de 201 caracteres', { nombre: largo(201) }, 'nombre'],
        ['área vacía', { area: '' }, 'area'],
        ['área de 101 caracteres', { area: largo(101) }, 'area'],
        ['cargo vacío', { cargo: '' }, 'cargo'],
        ['cargo de 101 caracteres', { cargo: largo(101) }, 'cargo'],
        ['salario sin decimales', { salarioIntegral: '500' }, 'salarioIntegral'],
        ['salario con un decimal', { salarioIntegral: '500.5' }, 'salarioIntegral'],
        ['salario con tres decimales', { salarioIntegral: '500.123' }, 'salarioIntegral'],
        ['salario con coma', { salarioIntegral: '500,00' }, 'salarioIntegral'],
        ['salario negativo', { salarioIntegral: '-5.00' }, 'salarioIntegral'],
        ['salario cero', { salarioIntegral: '0.00' }, 'salarioIntegral'],
        ['salario de 11 cifras enteras', { salarioIntegral: '10000000000.00' }, 'salarioIntegral'],
        ['salario numérico', { salarioIntegral: 500 }, 'salarioIntegral'],
        ['fecha vacía', { fechaIngreso: '' }, 'fechaIngreso'],
        ['fecha que no existe en el calendario', { fechaIngreso: '2023-02-30' }, 'fechaIngreso'],
        ['fecha con otro formato', { fechaIngreso: '16/01/2023' }, 'fechaIngreso'],
        ['fecha anterior a 1950', { fechaIngreso: '1949-12-31' }, 'fechaIngreso'],
        ['fecha futura', { fechaIngreso: '2026-10-01' }, 'fechaIngreso'],
      ];

      it.each(casos)('%s', async (_caso, cambio, campo) => {
        const antes = await totalDeEmpleados(a.id);
        const r = await ctx.como(a.rrhh).post('/empleados', datosNuevos(cambio));
        expect(r.status).toBe(400);
        expect(r.body.codigo).toBe('VALIDACION');
        expect(r.body.mensaje).toBe('Datos de entrada inválidos');
        expect(r.body.detalles).toEqual([{ campo, mensaje: expect.any(String) }]);
        expect(await totalDeEmpleados(a.id)).toBe(antes);
      });

      it.each(['cedula', 'nombre', 'area', 'cargo', 'salarioIntegral', 'fechaIngreso'])(
        'falta %s',
        async (campo) => {
          const cuerpo: Record<string, unknown> = datosNuevos();
          delete cuerpo[campo];
          const r = await ctx.como(a.rrhh).post('/empleados', cuerpo);
          expect(r.status).toBe(400);
          expect(r.body.detalles).toEqual([{ campo, mensaje: expect.stringMatching(/^Indica/) }]);
        },
      );

      it('un cuerpo vacío informa los seis campos a la vez', async () => {
        const r = await ctx.como(a.rrhh).post('/empleados', {});
        expect(r.status).toBe(400);
        expect(r.body.detalles.map((d: { campo: string }) => d.campo).sort()).toEqual([
          'area',
          'cargo',
          'cedula',
          'fechaIngreso',
          'nombre',
          'salarioIntegral',
        ]);
      });

      it('un cuerpo que no es un objeto se rechaza en español', async () => {
        const r = await ctx.como(a.rrhh).post('/empleados', []);
        expect(r.status).toBe(400);
        expect(r.body.detalles).toEqual([
          { campo: '', mensaje: 'Envía los datos como un objeto JSON' },
        ]);
      });

      it('los mensajes son para personas: sin códigos ni nombres técnicos', async () => {
        const r = await ctx.como(a.rrhh).post('/empleados', datosNuevos({ cedula: 'abc' }));
        expect(r.body.detalles[0].mensaje).toBe(
          'La cédula debe tener el formato V-12345678 o E-12345678 (de 6 a 9 dígitos)',
        );
      });
    });

    describe('cédula duplicada', () => {
      it('en la misma empresa: 409 DUPLICADO con un mensaje claro y sin tocar al original', async () => {
        const original = await registrar(a.rrhh, { cedula: 'V-40000001', nombre: 'Original' });
        const antes = {
          empleados: await totalDeEmpleados(a.id),
          saldos: await contar('saldo_disponible', a.id),
          auditorias: await contar('registro_auditoria', a.id),
        };
        const r = await ctx
          .como(a.rrhh)
          .post('/empleados', datosNuevos({ cedula: 'V-40000001', nombre: 'Intruso' }));
        expect(r.status).toBe(409);
        expect(r.body).toEqual({
          codigo: 'DUPLICADO',
          mensaje: 'Ya existe un empleado con esa cédula en la empresa',
        });
        expect((await filaDeEmpleado(original.id)).nombre).toBe('Original');
        // Un alta que no ocurrió no deja empleado, saldo ni auditoría.
        expect({
          empleados: await totalDeEmpleados(a.id),
          saldos: await contar('saldo_disponible', a.id),
          auditorias: await contar('registro_auditoria', a.id),
        }).toEqual(antes);
      });

      it('también cuenta si la cédula se escribe en minúsculas o con espacios', async () => {
        await registrar(a.rrhh, { cedula: 'V-40000002' });
        const r = await ctx
          .como(a.rrhh)
          .post('/empleados', datosNuevos({ cedula: ' v-40000002 ' }));
        expect(r.status).toBe(409);
        expect(r.body.codigo).toBe('DUPLICADO');
      });

      it('en otra empresa sí se permite (la cédula es única por empresa)', async () => {
        const deA = await registrar(a.rrhh, { cedula: 'V-40000003' });
        const deB = await registrar(b.rrhh, { cedula: 'V-40000003' });
        expect(deB.id).not.toBe(deA.id);
        expect(deA.empresaId).toBe(a.id);
        expect(deB.empresaId).toBe(b.id);
      });

      it('la cédula de un empleado inactivo no se puede reutilizar (RN-14: no se borra)', async () => {
        const inactivo = await registrar(a.rrhh, { cedula: 'V-40000004' });
        expect((await ctx.como(a.rrhh).delete(`/empleados/${inactivo.id}`)).status).toBe(204);
        const r = await ctx.como(a.rrhh).post('/empleados', datosNuevos({ cedula: 'V-40000004' }));
        expect(r.status).toBe(409);
      });

      it('dos altas simultáneas con la misma cédula: una da 201 y la otra 409, y queda un solo empleado', async () => {
        const cuerpo = datosNuevos({ cedula: 'V-40000005' });
        const cliente = ctx.como(a.rrhh);
        const respuestas = await Promise.all([
          cliente.post('/empleados', cuerpo),
          cliente.post('/empleados', cuerpo),
        ]);
        expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
        const { rows } = await pool.query<{ id: string }>(
          'SELECT id FROM empleado WHERE empresa_id = $1 AND cedula = $2',
          [a.id, 'V-40000005'],
        );
        expect(rows).toHaveLength(1);
        const ganadora = respuestas.find((r) => r.status === 201)!;
        expect(rows[0].id).toBe(ganadora.body.id);
        expect(await filasDeSaldo(pool, rows[0].id)).toHaveLength(1);
        expect(await auditoriaDelEmpleado(rows[0].id)).toHaveLength(1);
      });
    });

    it('crearUsuario en el alta: 400 con un mensaje claro y no se crea nada (iteración 2)', async () => {
      const antes = await totalDeEmpleados(a.id);
      const r = await ctx
        .como(a.rrhh)
        .post('/empleados', datosNuevos({ crearUsuario: { email: 'nuevo@empresa.demo' } }));
      expect(r.status).toBe(400);
      expect(r.body.codigo).toBe('VALIDACION');
      expect(r.body.detalles).toEqual([
        {
          campo: 'crearUsuario',
          mensaje:
            'Crear la cuenta desde el alta llega en la iteración 2; créala desde Usuarios de la empresa',
        },
      ]);
      expect(await totalDeEmpleados(a.id)).toBe(antes);
      const { rowCount } = await pool.query('SELECT 1 FROM usuario WHERE email = $1', [
        'nuevo@empresa.demo',
      ]);
      expect(rowCount).toBe(0);
    });

    it('si la auditoría falla, el alta se revierte: no queda empleado ni saldo', async () => {
      const antes = {
        empleados: await totalDeEmpleados(a.id),
        saldos: await contar('saldo_disponible', a.id),
        auditorias: await contar('registro_auditoria', a.id),
      };
      const cuerpo = datosNuevos({ cedula: 'V-40000006' });
      const r = await appConAuditoriaCaida().como(a.rrhh).post('/empleados', cuerpo);
      expect(r.status).toBe(500);
      expect(r.body.codigo).toBe('ERROR_INTERNO');
      expect({
        empleados: await totalDeEmpleados(a.id),
        saldos: await contar('saldo_disponible', a.id),
        auditorias: await contar('registro_auditoria', a.id),
      }).toEqual(antes);
      // La misma cédula se puede registrar después, con la auditoría ya funcionando.
      expect((await ctx.como(a.rrhh).post('/empleados', cuerpo)).status).toBe(201);
    });

    it('un salario enorme con una fecha de ingreso muy antigua: 400 claro (la garantía no cabe) y nada a medias', async () => {
      const antes = await totalDeEmpleados(a.id);
      const r = await ctx
        .como(a.rrhh)
        .post(
          '/empleados',
          datosNuevos({ salarioIntegral: '9999999999.99', fechaIngreso: '1950-01-01' }),
        );
      expect(r.status).toBe(400);
      expect(r.body.codigo).toBe('VALIDACION');
      expect(r.body.detalles).toEqual([
        { campo: 'salarioIntegral', mensaje: expect.stringContaining('demasiado alto') },
      ]);
      expect(await totalDeEmpleados(a.id)).toBe(antes);
    });

    it('el salario máximo con una fecha reciente sí se registra', async () => {
      const r = await ctx
        .como(a.rrhh)
        .post('/empleados', datosNuevos({ salarioIntegral: '9999999999.99' }));
      expect(r.status).toBe(201);
      expect(r.body.salarioIntegral).toBe('9999999999.99');
      expect((await filasDeSaldo(pool, r.body.id))[0].garantia_acumulada).toBe('19999999999.98');
    });
  });

  // ---------------------------------------------------------------------------------------
  // GET /empleados
  // ---------------------------------------------------------------------------------------

  describe('GET /empleados (listado)', () => {
    let c: EmpresaPrueba;

    /** Nómina fija de la empresa `c`: cédula, nombre, área y estado. */
    const nomina: [string, string, string, boolean][] = [
      ['V-10000001', 'Ana Pérez', 'Finanzas', true],
      ['V-10000002', 'Beatriz Gómez', 'Ventas', true],
      ['V-10000003', 'Carlos Díaz', 'Finanzas', false],
      ['E-10000004', 'Diana 100% Real', 'Operaciones', true],
      ['V-10000005', 'Elena_Mora', 'Ventas', true],
      ['V-10000006', 'Fabio Pérez', 'Finanzas', true],
      ['V-10000007', 'Gloria\\Ruiz', 'Ventas', true],
    ];
    const nombres = nomina.map(([, nombre]) => nombre);

    beforeAll(async () => {
      c = await prepararEmpresa(pool);
      for (const [cedula, nombre, area, activo] of nomina) {
        await pool.query(
          `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso, activo)
           VALUES ($1, $2, $3, $4, 'Analista', 400, '2023-01-16', $5)`,
          [c.id, cedula, nombre, area, activo],
        );
      }
    });

    const listar = (url = '') => ctx.como(c.rrhh).get(`/empleados${url}`);
    const nombresDe = (r: { body: { datos: Empleado[] } }) => r.body.datos.map((e) => e.nombre);
    const consulta = (parametros: Record<string, string>) =>
      '?' + new URLSearchParams(parametros).toString();

    it('devuelve la página con el esquema Paginado<Empleado> del OpenAPI, ordenada por nombre', async () => {
      const r = await listar();
      expect(r.status).toBe(200);
      expect(r.body).toEqual({
        datos: expect.any(Array),
        pagina: 1,
        tamanoPagina: 20,
        total: 7,
      });
      expect(nombresDe(r)).toEqual(nombres);
      for (const e of r.body.datos) {
        expect(Object.keys(e).sort()).toEqual([
          'activo',
          'area',
          'cargo',
          'cedula',
          'empresaId',
          'fechaIngreso',
          'id',
          'nombre',
          'salarioIntegral',
        ]);
        expect(e.empresaId).toBe(c.id);
        expect(e.salarioIntegral).toBe('400.00');
        expect(e.fechaIngreso).toBe('2023-01-16');
      }
    });

    it('incluye a los inactivos si no se filtra por estado', async () => {
      const r = await listar();
      expect(r.body.datos.find((e: Empleado) => e.nombre === 'Carlos Díaz').activo).toBe(false);
    });

    it('desempata los nombres iguales por id: el orden es estable', async () => {
      const d = await prepararEmpresa(pool);
      await pool.query(
        `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
         VALUES ($1, 'V-11000001', 'Zoe Clon', 'Zeta', 'Analista', 400, '2023-01-16'),
                ($1, 'V-11000002', 'Zoe Clon', 'Zeta', 'Analista', 400, '2023-01-16'),
                ($1, 'V-11000003', 'Zoe Clon', 'Zeta', 'Analista', 400, '2023-01-16')`,
        [d.id],
      );
      const r = await ctx.como(d.rrhh).get('/empleados');
      const ids = r.body.datos.map((e: Empleado) => e.id);
      expect(ids).toHaveLength(3);
      expect(ids).toEqual([...ids].sort());
    });

    describe('paginación', () => {
      it('reparte los empleados en páginas y siempre informa el total', async () => {
        const paginas = await Promise.all(
          [1, 2, 3].map((n) => listar(consulta({ pagina: String(n), tamanoPagina: '3' }))),
        );
        expect(paginas.map((r) => nombresDe(r))).toEqual([
          nombres.slice(0, 3),
          nombres.slice(3, 6),
          nombres.slice(6),
        ]);
        for (const [i, r] of paginas.entries()) {
          expect(r.body).toMatchObject({ pagina: i + 1, tamanoPagina: 3, total: 7 });
        }
      });

      it('una página más allá del final viene vacía pero conserva el total', async () => {
        const r = await listar(consulta({ pagina: '9', tamanoPagina: '3' }));
        expect(r.status).toBe(200);
        expect(r.body).toEqual({ datos: [], pagina: 9, tamanoPagina: 3, total: 7 });
      });

      it('el total respeta los filtros, no solo la página', async () => {
        const r = await listar(consulta({ buscar: 'pérez', tamanoPagina: '1' }));
        expect(nombresDe(r)).toEqual(['Ana Pérez']);
        expect(r.body.total).toBe(2);
      });

      it.each([
        ['pagina=0', { pagina: '0' }],
        ['pagina=abc', { pagina: 'abc' }],
        ['tamanoPagina=0', { tamanoPagina: '0' }],
        ['tamanoPagina=101', { tamanoPagina: '101' }],
      ])('%s: 400 VALIDACION', async (_caso, parametros) => {
        const r = await listar(consulta(parametros));
        expect(r.status).toBe(400);
        expect(r.body.codigo).toBe('VALIDACION');
      });

      it('acepta hasta 100 por página', async () => {
        expect((await listar(consulta({ tamanoPagina: '100' }))).status).toBe(200);
      });
    });

    describe('búsqueda por cédula o nombre', () => {
      it('por nombre, sin distinguir mayúsculas y en cualquier parte del nombre', async () => {
        expect(nombresDe(await listar(consulta({ buscar: 'ANA' })))).toEqual([
          'Ana Pérez',
          'Diana 100% Real',
        ]);
        expect(nombresDe(await listar(consulta({ buscar: 'pérez' })))).toEqual([
          'Ana Pérez',
          'Fabio Pérez',
        ]);
      });

      it('por cédula, completa o parcial, sin distinguir mayúsculas', async () => {
        expect(nombresDe(await listar(consulta({ buscar: 'V-10000002' })))).toEqual([
          'Beatriz Gómez',
        ]);
        expect(nombresDe(await listar(consulta({ buscar: '10000005' })))).toEqual(['Elena_Mora']);
        expect(nombresDe(await listar(consulta({ buscar: 'e-1000' })))).toEqual([
          'Diana 100% Real',
        ]);
        expect((await listar(consulta({ buscar: 'V-1000000' }))).body.total).toBe(6);
      });

      it('recorta los espacios de la búsqueda', async () => {
        expect(nombresDe(await listar(consulta({ buscar: '  Beatriz  ' })))).toEqual([
          'Beatriz Gómez',
        ]);
      });

      it('sin coincidencias devuelve una página vacía', async () => {
        const r = await listar(consulta({ buscar: 'nadie' }));
        expect(r.body).toEqual({ datos: [], pagina: 1, tamanoPagina: 20, total: 0 });
      });

      it.each([
        ['%', ['Diana 100% Real']],
        ['100%', ['Diana 100% Real']],
        ['_', ['Elena_Mora']],
        ['a_m', ['Elena_Mora']],
        ['\\', ['Gloria\\Ruiz']],
        ['\\R', ['Gloria\\Ruiz']],
        ['%%', []],
        ['__', []],
        ['%\\', []],
      ])('los comodines de LIKE se buscan como texto literal: %j', async (buscar, esperados) => {
        const r = await listar(consulta({ buscar }));
        expect(r.status).toBe(200);
        expect(nombresDe(r)).toEqual(esperados);
      });
    });

    describe('filtros por área y estado', () => {
      it('el área es una coincidencia exacta', async () => {
        expect(nombresDe(await listar(consulta({ area: 'Finanzas' })))).toEqual([
          'Ana Pérez',
          'Carlos Díaz',
          'Fabio Pérez',
        ]);
        expect(nombresDe(await listar(consulta({ area: 'finanzas' })))).toEqual([]);
        expect(nombresDe(await listar(consulta({ area: 'Fin' })))).toEqual([]);
      });

      it('activo=true solo trae a los activos y activo=false solo a los inactivos', async () => {
        expect((await listar(consulta({ activo: 'true' }))).body.total).toBe(6);
        expect(nombresDe(await listar(consulta({ activo: 'false' })))).toEqual(['Carlos Díaz']);
      });

      it('los filtros se combinan', async () => {
        expect(nombresDe(await listar(consulta({ area: 'Finanzas', activo: 'true' })))).toEqual([
          'Ana Pérez',
          'Fabio Pérez',
        ]);
        expect(
          nombresDe(await listar(consulta({ buscar: 'pérez', area: 'Finanzas', activo: 'true' }))),
        ).toEqual(['Ana Pérez', 'Fabio Pérez']);
        expect(nombresDe(await listar(consulta({ buscar: 'pérez', area: 'Ventas' })))).toEqual([]);
        expect(nombresDe(await listar(consulta({ buscar: 'carlos', activo: 'true' })))).toEqual([]);
      });

      it('un parámetro vacío equivale a no filtrar', async () => {
        const r = await listar('?buscar=&area=');
        expect(r.body.total).toBe(7);
      });

      it('activo con un valor que no es true ni false: 400', async () => {
        const r = await listar(consulta({ activo: 'quizas' }));
        expect(r.status).toBe(400);
        expect(r.body.detalles).toEqual([
          { campo: 'activo', mensaje: 'El filtro "activo" debe ser true o false' },
        ]);
      });

      it('una búsqueda de más de 100 caracteres: 400', async () => {
        const r = await listar(consulta({ buscar: 'x'.repeat(101) }));
        expect(r.status).toBe(400);
        expect(r.body.detalles[0].campo).toBe('buscar');
      });
    });

    describe('aislamiento entre empresas (RN-13)', () => {
      it('RRHH de otra empresa no ve a los empleados de la nómina ni al buscarlos por cédula o nombre', async () => {
        const ajena = await prepararEmpresa(pool);
        const propio = await registrar(ajena.rrhh, { nombre: 'Ana Pérez' });
        const propia = ctx.como(ajena.rrhh);

        const todos = await propia.get('/empleados');
        expect(todos.body.datos.map((e: Empleado) => e.id)).toEqual([propio.id]);
        expect(todos.body.total).toBe(1);

        // El mismo nombre existe en `c`: cada RRHH solo ve el de su empresa.
        const porNombre = await propia.get(`/empleados${consulta({ buscar: 'Ana Pérez' })}`);
        expect(porNombre.body.datos.map((e: Empleado) => e.id)).toEqual([propio.id]);
        const porCedula = await propia.get(`/empleados${consulta({ buscar: 'V-10000001' })}`);
        expect(porCedula.body).toMatchObject({ datos: [], total: 0 });
      });

      it('un empresaId en la URL no cambia la empresa: sale solo del token', async () => {
        const ajena = await prepararEmpresa(pool);
        const r = await ctx.como(ajena.rrhh).get(`/empleados${consulta({ empresaId: c.id })}`);
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ datos: [], total: 0 });
      });

      it('y al revés: RRHH de la nómina ve solo la suya', async () => {
        const r = await listar(consulta({ tamanoPagina: '100' }));
        expect(r.body.datos.every((e: Empleado) => e.empresaId === c.id)).toBe(true);
        expect(r.body.total).toBe(7);
      });
    });
  });

  // ---------------------------------------------------------------------------------------
  // GET /empleados/{id}
  // ---------------------------------------------------------------------------------------

  describe('GET /empleados/{id} (consulta)', () => {
    it('RRHH de la misma empresa: 200 con el esquema exacto del OpenAPI', async () => {
      const id = await crearEmpleadoDe(a, { salario: '400.00', fechaIngreso: '2023-01-16' });
      const r = await ctx.como(a.rrhh).get(`/empleados/${id}`);
      expect(r.status).toBe(200);
      expect(r.body).toEqual({
        id,
        empresaId: a.id,
        cedula: expect.any(String),
        nombre: 'Luisa Rojas',
        area: 'Finanzas',
        cargo: 'Contadora',
        salarioIntegral: '400.00',
        fechaIngreso: '2023-01-16',
        activo: true,
      });
    });

    it('un empleado inactivo se sigue consultando (RN-14)', async () => {
      const id = await crearEmpleadoDe(a, { activo: false });
      const r = await ctx.como(a.rrhh).get(`/empleados/${id}`);
      expect(r.status).toBe(200);
      expect(r.body.activo).toBe(false);
    });

    it('el empleado consulta sus propios datos: 200', async () => {
      const ana = await nuevoEmpleado(pool, a.id);
      const r = await ctx.como(ana).get(`/empleados/${ana.empleadoId}`);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ id: ana.empleadoId, empresaId: a.id, activo: true });
      // Es el mismo registro que ve RRHH.
      expect(r.body).toEqual((await ctx.como(a.rrhh).get(`/empleados/${ana.empleadoId}`)).body);
    });

    it('el empleado no ve a un compañero de su empresa: 403', async () => {
      const ana = await nuevoEmpleado(pool, a.id);
      const companero = await crearEmpleadoDe(a);
      const r = await ctx.como(ana).get(`/empleados/${companero}`);
      expect(r.status).toBe(403);
      expect(r.body).toEqual({
        codigo: 'ACCESO_DENEGADO',
        mensaje: 'Solo puedes consultar tus propios datos',
      });
    });

    it('el empleado no ve a alguien de otra empresa: 403', async () => {
      const ana = await nuevoEmpleado(pool, a.id);
      const deB = await crearEmpleadoDe(b);
      const r = await ctx.como(ana).get(`/empleados/${deB}`);
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('ACCESO_DENEGADO');
    });

    it('aislamiento: RRHH de la empresa B no consulta a un empleado de la A (403) y no se filtra ningún dato', async () => {
      const deA = await registrar(a.rrhh, { nombre: 'Confidencial Alfa', cedula: 'V-50000001' });
      const r = await ctx.como(b.rrhh).get(`/empleados/${deA.id}`);
      expect(r.status).toBe(403);
      expect(r.body).toEqual({ codigo: 'ACCESO_DENEGADO', mensaje: 'Acceso denegado' });
      expect(JSON.stringify(r.body)).not.toMatch(/Confidencial|V-50000001|500\.00/);
      // Y el RRHH de la A sí lo ve.
      expect((await ctx.como(a.rrhh).get(`/empleados/${deA.id}`)).status).toBe(200);
    });

    it('un id que no existe: 404 con un mensaje claro', async () => {
      const r = await ctx.como(a.rrhh).get(`/empleados/${ID_INEXISTENTE}`);
      expect(r.status).toBe(404);
      expect(r.body).toEqual({ codigo: 'NO_ENCONTRADO', mensaje: 'Empleado no encontrado' });
      const ana = await nuevoEmpleado(pool, a.id);
      expect((await ctx.como(ana).get(`/empleados/${ID_INEXISTENTE}`)).status).toBe(404);
    });

    it.each(['123', 'no-es-un-uuid', '99999999-9999-4999-8999-99999999999'])(
      'un id mal formado (%s): 404, no un error del servidor',
      async (id) => {
        const r = await ctx.como(a.rrhh).get(`/empleados/${id}`);
        expect(r.status).toBe(404);
        expect(r.body.codigo).toBe('NO_ENCONTRADO');
      },
    );
  });

  // ---------------------------------------------------------------------------------------
  // Autorización por rol (matriz de impacto) y autenticación
  // ---------------------------------------------------------------------------------------

  describe('autorización por rol', () => {
    type Cliente = ReturnType<typeof ctx.como>;
    const operaciones: [string, (cliente: Cliente, id: string) => PromiseLike<request.Response>][] =
      [
        ['GET /empleados', (cl) => cl.get('/empleados')],
        ['POST /empleados', (cl) => cl.post('/empleados', datosNuevos())],
        ['GET /empleados/{id}', (cl, id) => cl.get(`/empleados/${id}`)],
        ['PUT /empleados/{id}', (cl, id) => cl.put(`/empleados/${id}`, { cargo: 'Intruso' })],
        ['DELETE /empleados/{id}', (cl, id) => cl.delete(`/empleados/${id}`)],
        ['POST /empleados/importar', (cl) => cl.post('/empleados/importar')],
      ];

    describe.each([
      ['Tesorería', () => a.tesoreria],
      ['Finanzas', () => a.finanzas],
    ])('el rol %s', (_nombre, usuario) => {
      it.each(operaciones)('%s: 403', async (_operacion, llamar) => {
        const id = await crearEmpleadoDe(a);
        const antes = await totalDeEmpleados(a.id);
        const r = await llamar(ctx.como(usuario()), id);
        expect(r.status).toBe(403);
        expect(r.body.codigo).toBe('ACCESO_DENEGADO');
        expect(await totalDeEmpleados(a.id)).toBe(antes);
        expect(await filaDeEmpleado(id)).toMatchObject({ cargo: 'Contadora', activo: true });
      });
    });

    it.each(operaciones)(
      'el administrador de la plataforma, %s: 403',
      async (_operacion, llamar) => {
        const plataforma = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
        const id = await crearEmpleadoDe(a);
        const r = await llamar(ctx.como(plataforma), id);
        expect(r.status).toBe(403);
        expect(r.body.codigo).toBe('ACCESO_DENEGADO');
        expect(await filaDeEmpleado(id)).toMatchObject({ cargo: 'Contadora', activo: true });
      },
    );

    describe('el empleado solo consulta lo suyo', () => {
      it.each(operaciones.filter(([nombre]) => nombre !== 'GET /empleados/{id}'))(
        '%s: 403',
        async (_operacion, llamar) => {
          const ana = await nuevoEmpleado(pool, a.id);
          const antes = await totalDeEmpleados(a.id);
          const r = await llamar(ctx.como(ana), ana.empleadoId!);
          expect(r.status).toBe(403);
          expect(r.body.codigo).toBe('ACCESO_DENEGADO');
          expect(await totalDeEmpleados(a.id)).toBe(antes);
        },
      );

      it('no puede subirse el salario ni desactivarse a sí mismo', async () => {
        const ana = await nuevoEmpleado(pool, a.id);
        const cliente = ctx.como(ana);
        expect(
          (await cliente.put(`/empleados/${ana.empleadoId}`, { salarioIntegral: '99999.00' }))
            .status,
        ).toBe(403);
        expect((await cliente.delete(`/empleados/${ana.empleadoId}`)).status).toBe(403);
        expect(await filaDeEmpleado(ana.empleadoId!)).toMatchObject({
          salario_integral: '400.00',
          activo: true,
        });
      });
    });

    describe('sin token: 401', () => {
      it.each([
        ['get', '/empleados'],
        ['post', '/empleados'],
        ['get', `/empleados/${ID_INEXISTENTE}`],
        ['put', `/empleados/${ID_INEXISTENTE}`],
        ['delete', `/empleados/${ID_INEXISTENTE}`],
        ['post', '/empleados/importar'],
      ] as const)('%s %s', async (metodo, ruta) => {
        const r = await request(ctx.app)[metodo](`/api${ruta}`);
        expect(r.status).toBe(401);
        expect(r.body.codigo).toBe('NO_AUTENTICADO');
      });

      it('con un token inválido también', async () => {
        const r = await request(ctx.app).get('/api/empleados').set('Authorization', 'Bearer falso');
        expect(r.status).toBe(401);
      });
    });

    it('la importación CSV sigue pendiente (501): es de la iteración 2', async () => {
      const r = await ctx.como(a.rrhh).post('/empleados/importar');
      expect(r.status).toBe(501);
      expect(r.body.codigo).toBe('NO_IMPLEMENTADO');
    });
  });
});
