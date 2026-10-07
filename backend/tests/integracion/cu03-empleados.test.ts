import type { Pool } from 'pg';
import type { Empleado } from '@alfa/shared';
import { ServicioEmpresasPg, type ServicioEmpresas } from '../../src/modules/empresas';
import { prepararEmpresa, type EmpresaPrueba } from './cu01-ayudantes';
import {
  crearBdTemporal,
  describirConBd,
  type BdTemporal,
  type UsuarioPrueba,
} from './cu02-ayudantes';
import {
  appCu03,
  congelarFecha,
  descongelarFecha,
  filasDeSaldo,
  GARANTIA_1000,
} from './cu03-ayudantes';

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
});
