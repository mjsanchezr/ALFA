/**
 * Pruebas del cálculo de garantía y saldo disponible contra PostgreSQL real: recalcular, obtener,
 * listar y guardar saldos con las solicitudes y los tipos de anticipo reales.
 *
 * Qué prueba: backend/src/modules/empleados/index.ts,
 *   backend/src/modules/empleados/datos/saldos.ts, backend/src/modules/empresas/index.ts,
 *   backend/src/modules/solicitudes/index.ts, backend/src/shared/db/transaccion.ts.
 * Diagramas: componentes (33), empleados/pruebas (src > modules > empleados).
 */
import type { Pool } from 'pg';
import request from 'supertest';
import { ServicioEmpleadosPg } from '..';
import { guardarSaldo } from '../datos/saldos';
import { ServicioEmpresasPg } from '../../empresas';
import { ServicioSolicitudesPg } from '../../solicitudes';
import { enTransaccion } from '../../../shared/db/transaccion';
import {
  solicitudEnviada,
  nuevoEmpleado,
  prepararEmpresa,
  type EmpresaPrueba,
} from '../../../../tests/ayudantes-solicitudes';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';
import {
  appCu03,
  congelarFecha,
  crearEmpleado,
  descongelarFecha,
  filasDeSaldo,
  GARANTIA_1000,
  HOY,
  insertarSolicitud,
} from './ayudantes';

const ID_INEXISTENTE = '99999999-9999-4999-8999-999999999999';
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Issue #24 — Cálculo de garantía y saldo disponible (UC-03.3, RF-EML-03) contra PostgreSQL
 * real, con las solicitudes de CU-01 y los tipos de CU-02 reales.
 */
describirConBd('CU-03 saldos (PostgreSQL)', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let a: EmpresaPrueba;
  let b: EmpresaPrueba;
  let servicio: ServicioEmpleadosPg;
  let ctx: ReturnType<typeof appCu03>;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    a = await prepararEmpresa(pool);
    b = await prepararEmpresa(pool);
    congelarFecha();
    ctx = appCu03(pool);
    servicio = ctx.empleados;
  }, 60_000);

  afterAll(async () => {
    descongelarFecha();
    await bd?.cerrar();
  });

  describe('obtenerEmpleado', () => {
    it('devuelve el empleado con montos y fechas como texto', async () => {
      const id = await crearEmpleado(pool, a.id, { salario: '400.00', fechaIngreso: '2023-01-16' });
      expect(await servicio.obtenerEmpleado(a.id, id)).toEqual({
        id,
        empresaId: a.id,
        cedula: expect.stringMatching(/^V-/),
        nombre: 'Luisa Rojas',
        area: 'Finanzas',
        cargo: 'Contadora',
        salarioIntegral: '400.00',
        fechaIngreso: '2023-01-16',
        activo: true,
      });
    });

    it('un empleado inactivo se sigue consultando (RN-14)', async () => {
      const id = await crearEmpleado(pool, a.id, { activo: false });
      expect((await servicio.obtenerEmpleado(a.id, id))?.activo).toBe(false);
    });

    it('es null si el empleado es de otra empresa, no existe o el id no es UUID (RN-13)', async () => {
      const id = await crearEmpleado(pool, a.id);
      expect(await servicio.obtenerEmpleado(b.id, id)).toBeNull();
      expect(await servicio.obtenerEmpleado(a.id, ID_INEXISTENTE)).toBeNull();
      expect(await servicio.obtenerEmpleado(a.id, 'no-es-uuid')).toBeNull();
      expect(await servicio.obtenerEmpleado('no-es-uuid', id)).toBeNull();
    });
  });

  describe('recalcularSaldo', () => {
    it('salario 400,00, ingreso 2023-01-16 → garantía 2853,33 y tope 2139,99, guardados en BD', async () => {
      const id = await crearEmpleado(pool, a.id, { salario: '400.00', fechaIngreso: '2023-01-16' });
      const saldo = await servicio.recalcularSaldo(a.id, id, a.tipoId);
      expect(saldo).toEqual({
        empleadoId: id,
        tipoId: a.tipoId,
        garantiaAcumulada: '2853.33',
        tope: '2139.99',
        montoAnticipado: '0.00',
        montoComprometido: '0.00',
        montoDisponible: '2139.99',
        fechaCalculo: expect.stringMatching(FECHA_ISO),
      });
      expect(await filasDeSaldo(pool, id)).toEqual([
        {
          tipo_id: a.tipoId,
          garantia_acumulada: '2853.33',
          tope: '2139.99',
          monto_anticipado: '0.00',
          monto_comprometido: '0.00',
          monto_disponible: '2139.99',
        },
      ]);
    });

    it('recalcular dos veces no duplica la fila y actualiza la fecha de cálculo', async () => {
      const id = await crearEmpleado(pool, a.id);
      const primero = await servicio.recalcularSaldo(a.id, id, a.tipoId);
      await pool.query(
        `UPDATE saldo_disponible SET fecha_calculo = now() - interval '1 day' WHERE empleado_id = $1`,
        [id],
      );
      const segundo = await servicio.recalcularSaldo(a.id, id, a.tipoId);
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
      const { rows } = await pool.query<{ reciente: boolean }>(
        `SELECT fecha_calculo > now() - interval '1 hour' AS reciente
           FROM saldo_disponible WHERE empleado_id = $1`,
        [id],
      );
      expect(rows[0].reciente).toBe(true);
      expect({ ...segundo, fechaCalculo: '' }).toEqual({ ...primero, fechaCalculo: '' });
    });

    it('al pasar el tiempo la garantía crece: el mes siguiente cambia el resultado', async () => {
      const id = await crearEmpleado(pool, a.id, { salario: '400.00', fechaIngreso: '2023-01-16' });
      await servicio.recalcularSaldo(a.id, id, a.tipoId);
      // 16-oct-2026: 45 meses → 15 trimestres + 4 días = 229 días → 400 × 229 / 30 = 3053,33.
      const despues = new ServicioEmpleadosPg(
        pool,
        () => ({
          empresas: new ServicioEmpresasPg(pool),
          solicitudes: new ServicioSolicitudesPg(pool),
        }),
        () => new Date('2026-10-16T15:00:00Z'),
      );
      const saldo = await despues.recalcularSaldo(a.id, id, a.tipoId);
      expect(saldo).toMatchObject({ garantiaAcumulada: '3053.33', tope: '2289.99' });
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
    });

    it('usa la fecha de hoy en Caracas, no la UTC (a las 22:00 en Caracas aún es el mismo día)', async () => {
      // Ingreso 2025-10-01: el 30-sep-2026 en Caracas son 11 meses (3 trimestres = 45 días)…
      const id = await crearEmpleado(pool, a.id, { salario: '300.00', fechaIngreso: '2025-10-01' });
      const deps = () => ({
        empresas: new ServicioEmpresasPg(pool),
        solicitudes: new ServicioSolicitudesPg(pool),
      });
      // …aunque en UTC ya sea 1-oct-2026 (02:00 UTC = 22:00 del 30-sep en Caracas): 300 × 45 / 30.
      const tarde = new ServicioEmpleadosPg(pool, deps, () => new Date('2026-10-01T02:00:00Z'));
      expect((await tarde.recalcularSaldo(a.id, id, a.tipoId)).garantiaAcumulada).toBe('450.00');
      // Con 04:00 UTC ya es 1-oct en Caracas: 12 meses = 4 trimestres = 60 días → 300 × 60 / 30.
      const manana = new ServicioEmpleadosPg(pool, deps, () => new Date('2026-10-01T04:00:00Z'));
      expect((await manana.recalcularSaldo(a.id, id, a.tipoId)).garantiaAcumulada).toBe('600.00');
    });

    it('descuenta lo pagado y lo comprometido reales de CU-01', async () => {
      // Garantía 1000,00 → tope 750,00; pagado 300,00 → disponible 450,00 (sección 9.1).
      const id = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '300.00',
      });
      expect(await servicio.recalcularSaldo(a.id, id, a.tipoId)).toMatchObject({
        garantiaAcumulada: '1000.00',
        tope: '750.00',
        montoAnticipado: '300.00',
        montoComprometido: '0.00',
        montoDisponible: '450.00',
      });
    });

    it('una solicitud abierta por 400,00 deja 350,00 disponibles', async () => {
      const id = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'EN_REVISION',
        monto: '400.00',
      });
      expect(await servicio.recalcularSaldo(a.id, id, a.tipoId)).toMatchObject({
        montoAnticipado: '0.00',
        montoComprometido: '400.00',
        montoDisponible: '350.00',
      });
    });

    it('comprometen EN_REVISION, APROBADA y PAGO_INSTRUIDO; no cuentan borrador, enviada, rechazada ni cancelada', async () => {
      const id = await crearEmpleado(pool, a.id);
      const nueva = (estado: Parameters<typeof insertarSolicitud>[1]['estado'], monto: string) =>
        insertarSolicitud(pool, {
          empresaId: a.id,
          empleadoId: id,
          tipoId: a.tipoId,
          estado,
          monto,
        });
      await nueva('EN_REVISION', '100.00');
      await nueva('APROBADA', '50.50');
      await nueva('PAGO_INSTRUIDO', '20.25');
      await nueva('PAGADA', '10.10');
      await nueva('BORRADOR', '300.00');
      await nueva('ENVIADA', '300.00');
      await nueva('RECHAZADA', '300.00');
      await nueva('CANCELADA', '300.00');
      expect(await servicio.recalcularSaldo(a.id, id, a.tipoId)).toMatchObject({
        montoAnticipado: '10.10',
        montoComprometido: '170.75',
        montoDisponible: '569.15',
      });
    });

    it('tope consumido → disponible 0,00 y nunca negativo aunque lo comprometido lo supere', async () => {
      const id = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '750.00',
      });
      expect((await servicio.recalcularSaldo(a.id, id, a.tipoId)).montoDisponible).toBe('0.00');
      // Un caso inconsistente (más pagado que el tope) tampoco produce un disponible negativo.
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'EN_REVISION',
        monto: '10.00',
      });
      const saldo = await servicio.recalcularSaldo(a.id, id, a.tipoId);
      expect(saldo).toMatchObject({ montoComprometido: '10.00', montoDisponible: '0.00' });
    });

    it('las solicitudes de otro empleado no cuentan', async () => {
      const id = await crearEmpleado(pool, a.id);
      const otro = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: otro,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '700.00',
      });
      expect((await servicio.recalcularSaldo(a.id, id, a.tipoId)).montoDisponible).toBe('750.00');
    });

    it('ingreso reciente (menos de 3 meses) → garantía, tope y disponible en 0,00', async () => {
      const id = await crearEmpleado(pool, a.id, { fechaIngreso: '2026-07-31' });
      expect(await servicio.recalcularSaldo(a.id, id, a.tipoId)).toMatchObject({
        garantiaAcumulada: '0.00',
        tope: '0.00',
        montoDisponible: '0.00',
      });
    });

    it('fecha de ingreso futura → todo en cero', async () => {
      const id = await crearEmpleado(pool, a.id, { fechaIngreso: '2027-03-01' });
      expect(await servicio.recalcularSaldo(a.id, id, a.tipoId)).toMatchObject({
        garantiaAcumulada: '0.00',
        tope: '0.00',
      });
    });

    it('usa el porcentaje de tope del tipo de anticipo y el 75% si no tiene', async () => {
      const c = await prepararEmpresa(pool);
      const id = await crearEmpleado(pool, c.id);
      await pool.query('UPDATE tipo_anticipo SET tope_porcentaje = 50 WHERE id = $1', [c.tipoId]);
      expect(await servicio.recalcularSaldo(c.id, id, c.tipoId)).toMatchObject({ tope: '500.00' });
      await pool.query('UPDATE tipo_anticipo SET tope_porcentaje = NULL WHERE id = $1', [c.tipoId]);
      expect(await servicio.recalcularSaldo(c.id, id, c.tipoId)).toMatchObject({ tope: '750.00' });
    });

    it('si un cálculo falla, el siguiente del mismo empleado igual se ejecuta y recibe su propio resultado', async () => {
      const id = await crearEmpleado(pool, a.id);
      const real = new ServicioSolicitudesPg(pool);
      let llamadas = 0;
      const conFalloUnico = new ServicioEmpleadosPg(pool, () => ({
        empresas: new ServicioEmpresasPg(pool),
        solicitudes: {
          montosPorEmpleado: async (...args: Parameters<typeof real.montosPorEmpleado>) => {
            if (++llamadas === 1) throw new Error('CU-01 no responde');
            return real.montosPorEmpleado(...args);
          },
          obtenerSolicitud: real.obtenerSolicitud.bind(real),
        },
      }));
      const [primero, segundo] = await Promise.allSettled([
        conFalloUnico.recalcularSaldo(a.id, id, a.tipoId),
        conFalloUnico.recalcularSaldo(a.id, id, a.tipoId),
      ]);
      // Cuál de los dos entra primero a la cola depende de las consultas previas de cada uno:
      // falla solo el que entra primero y el otro no queda bloqueado por ese fallo.
      expect([primero.status, segundo.status].sort()).toEqual(['fulfilled', 'rejected']);
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
    });

    it('cálculos simultáneos del mismo empleado dejan una sola fila con el último valor', async () => {
      const id = await crearEmpleado(pool, a.id);
      await Promise.all(
        Array.from({ length: 8 }, () => servicio.recalcularSaldo(a.id, id, a.tipoId)),
      );
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'APROBADA',
        monto: '250.00',
      });
      await Promise.all(
        Array.from({ length: 8 }, () => servicio.recalcularSaldo(a.id, id, a.tipoId)),
      );
      const filas = await filasDeSaldo(pool, id);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({ monto_comprometido: '250.00', monto_disponible: '500.00' });
    });

    describe('orden de los cálculos del mismo empleado', () => {
      /**
       * Servicio cuya primera lectura de CU-01 es lenta y devuelve el valor viejo, y cuyas
       * lecturas siguientes son inmediatas y devuelven el valor nuevo: sin turnos, la lectura
       * vieja terminaría de guardar la última y pisaría el saldo reciente.
       */
      const servicioConLecturaLenta = (llamadas: { n: number }) => {
        const real = new ServicioSolicitudesPg(pool);
        return new ServicioEmpleadosPg(pool, () => ({
          empresas: new ServicioEmpresasPg(pool),
          solicitudes: {
            montosPorEmpleado: async () => {
              if (++llamadas.n === 1) {
                await new Promise((resolver) => setTimeout(resolver, 300));
                return { pagado: '0.00', comprometido: '0.00' };
              }
              return { pagado: '0.00', comprometido: '400.00' };
            },
            obtenerSolicitud: real.obtenerSolicitud.bind(real),
          },
        }));
      };

      it('un cálculo lento y viejo no pisa al reciente del mismo servicio', async () => {
        const id = await crearEmpleado(pool, a.id);
        const s = servicioConLecturaLenta({ n: 0 });
        await Promise.all([
          s.recalcularSaldo(a.id, id, a.tipoId),
          s.recalcularSaldo(a.id, id, a.tipoId),
        ]);
        expect(await filasDeSaldo(pool, id)).toEqual([
          expect.objectContaining({ monto_comprometido: '400.00', monto_disponible: '350.00' }),
        ]);
      });

      it('tampoco entre dos instancias del servicio (la de las rutas y la de dependencias)', async () => {
        const id = await crearEmpleado(pool, a.id);
        const llamadas = { n: 0 };
        // Ambas comparten el contador: la primera lectura (la lenta) es la de la primera instancia.
        const uno = servicioConLecturaLenta(llamadas);
        const otro = servicioConLecturaLenta(llamadas);
        await Promise.all([
          uno.recalcularSaldo(a.id, id, a.tipoId),
          otro.recalcularSaldo(a.id, id, a.tipoId),
        ]);
        expect(await filasDeSaldo(pool, id)).toEqual([
          expect.objectContaining({ monto_comprometido: '400.00', monto_disponible: '350.00' }),
        ]);
      });
    });

    it('falla con un error claro si el empleado es de otra empresa o no existe (RN-13)', async () => {
      const id = await crearEmpleado(pool, a.id);
      await expect(servicio.recalcularSaldo(b.id, id, b.tipoId)).rejects.toThrow('no existe');
      await expect(servicio.recalcularSaldo(a.id, ID_INEXISTENTE, a.tipoId)).rejects.toThrow(
        'no existe',
      );
      await expect(servicio.recalcularSaldo(a.id, 'no-es-uuid', a.tipoId)).rejects.toThrow(
        'no existe',
      );
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
    });

    it('falla si el tipo no existe, es de otra empresa o no es de prestaciones', async () => {
      const id = await crearEmpleado(pool, a.id);
      await expect(servicio.recalcularSaldo(a.id, id, ID_INEXISTENTE)).rejects.toThrow(
        'tipo de anticipo',
      );
      await expect(servicio.recalcularSaldo(a.id, id, b.tipoId)).rejects.toThrow(
        'tipo de anticipo',
      );
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre, tope_monto)
         VALUES ($1, 'JORNADA_EXTENDIDA', 'Reembolso por jornada extendida', 500) RETURNING id`,
        [a.id],
      );
      await expect(servicio.recalcularSaldo(a.id, id, rows[0].id)).rejects.toThrow(
        'solo hay saldo de prestaciones',
      );
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
    });
  });

  describe('obtenerSaldo', () => {
    it('si no hay fila para un empleado válido la calcula, la guarda y la devuelve', async () => {
      const id = await crearEmpleado(pool, a.id);
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
      const saldo = await servicio.obtenerSaldo(a.id, id, a.tipoId);
      expect(saldo).toMatchObject({
        empleadoId: id,
        tipoId: a.tipoId,
        tope: '750.00',
        montoDisponible: '750.00',
      });
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
    });

    it('si ya hay fila devuelve la guardada, sin recalcular', async () => {
      const id = await crearEmpleado(pool, a.id);
      await servicio.obtenerSaldo(a.id, id, a.tipoId);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '300.00',
      });
      expect((await servicio.obtenerSaldo(a.id, id, a.tipoId))?.montoDisponible).toBe('750.00');
      await servicio.recalcularSaldo(a.id, id, a.tipoId);
      expect((await servicio.obtenerSaldo(a.id, id, a.tipoId))?.montoDisponible).toBe('450.00');
    });

    it('es null para un empleado de otra empresa, sin crear nada (RN-13)', async () => {
      const id = await crearEmpleado(pool, a.id);
      expect(await servicio.obtenerSaldo(b.id, id, b.tipoId)).toBeNull();
      expect(await servicio.obtenerSaldo(b.id, id, a.tipoId)).toBeNull();
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
    });

    it('es null para un empleado inexistente o ids que no son UUID', async () => {
      const id = await crearEmpleado(pool, a.id);
      expect(await servicio.obtenerSaldo(a.id, ID_INEXISTENTE, a.tipoId)).toBeNull();
      expect(await servicio.obtenerSaldo(a.id, 'no-es-uuid', a.tipoId)).toBeNull();
      expect(await servicio.obtenerSaldo(a.id, id, 'no-es-uuid')).toBeNull();
    });

    it('es null para un tipo inexistente, de otra empresa, inactivo o que no es de prestaciones', async () => {
      const id = await crearEmpleado(pool, a.id);
      expect(await servicio.obtenerSaldo(a.id, id, ID_INEXISTENTE)).toBeNull();
      expect(await servicio.obtenerSaldo(a.id, id, b.tipoId)).toBeNull();

      const c = await prepararEmpresa(pool);
      const idC = await crearEmpleado(pool, c.id);
      await pool.query('UPDATE tipo_anticipo SET activo = FALSE WHERE id = $1', [c.tipoId]);
      expect(await servicio.obtenerSaldo(c.id, idC, c.tipoId)).toBeNull();

      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre) VALUES ($1, 'VIATICOS', 'Viáticos') RETURNING id`,
        [a.id],
      );
      expect(await servicio.obtenerSaldo(a.id, id, rows[0].id)).toBeNull();
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
      expect(await filasDeSaldo(pool, idC)).toHaveLength(0);
    });
  });

  describe('listarSaldos', () => {
    it('recalcula y devuelve el saldo de cada tipo activo de prestaciones', async () => {
      const id = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '300.00',
      });
      const saldos = await servicio.listarSaldos(a.id, id);
      expect(saldos).toHaveLength(1);
      expect(saldos[0]).toMatchObject({
        tipoId: a.tipoId,
        tope: '750.00',
        montoDisponible: '450.00',
      });
    });

    it('ignora los tipos inactivos y los que no son de prestaciones', async () => {
      const c = await prepararEmpresa(pool);
      const id = await crearEmpleado(pool, c.id);
      await pool.query(
        `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre, tope_monto, activo)
         VALUES ($1, 'JORNADA_EXTENDIDA', 'Jornada', 500, TRUE), ($1, 'VIATICOS', 'Viáticos', NULL, TRUE)`,
        [c.id],
      );
      expect((await servicio.listarSaldos(c.id, id)).map((s) => s.tipoId)).toEqual([c.tipoId]);
      await pool.query('UPDATE tipo_anticipo SET activo = FALSE WHERE id = $1', [c.tipoId]);
      expect(await servicio.listarSaldos(c.id, id)).toEqual([]);
    });

    it('una empresa sin tipos devuelve una lista vacía', async () => {
      const sinTipos = await insertarEmpresa(pool);
      const id = await crearEmpleado(pool, sinTipos);
      expect(await servicio.listarSaldos(sinTipos, id)).toEqual([]);
    });
  });

  describe('guardarSaldo (para reutilizarlo dentro de otra transacción)', () => {
    /** Crea un empleado y arma los datos que recibe `guardarSaldo`. */
    const datos = async (empresaId: string, tipoId: string) => {
      const id = await crearEmpleado(pool, empresaId);
      return {
        id,
        datos: {
          empresaId,
          empleado: {
            id,
            salarioIntegral: GARANTIA_1000.salario,
            fechaIngreso: GARANTIA_1000.fechaIngreso,
          },
          tipoId,
          topePorcentaje: '75.00',
          hoy: HOY,
        },
      };
    };

    it('sin montos usa cero (empleado recién registrado) y confirma con la transacción', async () => {
      const { id, datos: d } = await datos(a.id, a.tipoId);
      const saldo = await enTransaccion(pool, (c) => guardarSaldo(c, d));
      expect(saldo).toMatchObject({
        garantiaAcumulada: '1000.00',
        tope: '750.00',
        montoAnticipado: '0.00',
        montoComprometido: '0.00',
        montoDisponible: '750.00',
      });
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
    });

    it('si la transacción se revierte, el saldo no queda guardado', async () => {
      const { id, datos: d } = await datos(a.id, a.tipoId);
      await expect(
        enTransaccion(pool, async (c) => {
          await guardarSaldo(c, d);
          throw new Error('falla posterior');
        }),
      ).rejects.toThrow('falla posterior');
      expect(await filasDeSaldo(pool, id)).toHaveLength(0);
    });

    it('con montos explícitos actualiza la fila existente en vez de duplicarla', async () => {
      const { id, datos: d } = await datos(a.id, a.tipoId);
      await guardarSaldo(pool, d);
      const saldo = await guardarSaldo(pool, { ...d, pagado: '300.00', comprometido: '100.00' });
      expect(saldo).toMatchObject({
        montoAnticipado: '300.00',
        montoComprometido: '100.00',
        montoDisponible: '350.00',
      });
      expect(await filasDeSaldo(pool, id)).toHaveLength(1);
    });

    it('la restricción de la base impide guardar un saldo de un empleado de otra empresa', async () => {
      const { datos: d } = await datos(a.id, a.tipoId);
      await expect(
        guardarSaldo(pool, { ...d, empresaId: b.id, tipoId: b.tipoId }),
      ).rejects.toThrow();
    });
  });

  describe('GET /empleados/{id}/saldos', () => {
    /** Ruta del saldo de un empleado. */
    const rutaSaldos = (id: string) => `/empleados/${id}/saldos`;

    it('RRHH de la misma empresa: 200 con el esquema exacto del OpenAPI (montos como texto)', async () => {
      const id = await crearEmpleado(pool, a.id);
      const r = await ctx.como(a.rrhh).get(rutaSaldos(id));
      expect(r.status).toBe(200);
      expect(r.body).toEqual([
        {
          empleadoId: id,
          tipoId: a.tipoId,
          garantiaAcumulada: '1000.00',
          tope: '750.00',
          montoAnticipado: '0.00',
          montoComprometido: '0.00',
          montoDisponible: '750.00',
          fechaCalculo: expect.stringMatching(FECHA_ISO),
        },
      ]);
      for (const campo of [
        'garantiaAcumulada',
        'tope',
        'montoAnticipado',
        'montoComprometido',
        'montoDisponible',
      ]) {
        expect(typeof r.body[0][campo]).toBe('string');
      }
    });

    it('refleja lo pagado y lo comprometido en el momento de la consulta', async () => {
      const id = await crearEmpleado(pool, a.id);
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'PAGADA',
        monto: '300.00',
      });
      await insertarSolicitud(pool, {
        empresaId: a.id,
        empleadoId: id,
        tipoId: a.tipoId,
        estado: 'EN_REVISION',
        monto: '100.00',
      });
      const r = await ctx.como(a.rrhh).get(rutaSaldos(id));
      expect(r.body[0]).toMatchObject({
        montoAnticipado: '300.00',
        montoComprometido: '100.00',
        montoDisponible: '350.00',
      });
    });

    it('el empleado consulta su propio saldo: 200', async () => {
      const ana = await nuevoEmpleado(pool, a.id);
      const r = await ctx.como(ana).get(rutaSaldos(ana.empleadoId!));
      expect(r.status).toBe(200);
      expect(r.body).toHaveLength(1);
      expect(r.body[0].empleadoId).toBe(ana.empleadoId);
    });

    it('el empleado no puede consultar a otro empleado, ni de su empresa ni de otra: 403', async () => {
      const ana = await nuevoEmpleado(pool, a.id);
      const companero = await crearEmpleado(pool, a.id);
      const deOtraEmpresa = await crearEmpleado(pool, b.id);
      for (const ajeno of [companero, deOtraEmpresa]) {
        const r = await ctx.como(ana).get(rutaSaldos(ajeno));
        expect(r.status).toBe(403);
        expect(r.body.codigo).toBe('ACCESO_DENEGADO');
        expect(await filasDeSaldo(pool, ajeno)).toHaveLength(0);
      }
    });

    it('aislamiento: RRHH de la empresa A no ve a un empleado de la B (403) y no se calcula nada', async () => {
      const deB = await crearEmpleado(pool, b.id);
      const r = await ctx.como(a.rrhh).get(rutaSaldos(deB));
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('ACCESO_DENEGADO');
      expect(JSON.stringify(r.body)).not.toContain(deB);
      expect(await filasDeSaldo(pool, deB)).toHaveLength(0);
      // Y al revés: el RRHH de la B sí lo ve.
      expect((await ctx.como(b.rrhh).get(rutaSaldos(deB))).status).toBe(200);
    });

    it.each([
      ['tesorería', () => a.tesoreria],
      ['finanzas', () => a.finanzas],
    ])('el rol %s no tiene acceso: 403', async (_nombre, usuario) => {
      const id = await crearEmpleado(pool, a.id);
      const r = await ctx.como(usuario()).get(rutaSaldos(id));
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('ACCESO_DENEGADO');
    });

    it('el administrador de la plataforma no tiene acceso: 403', async () => {
      const plataforma = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
      const id = await crearEmpleado(pool, a.id);
      expect((await ctx.como(plataforma).get(rutaSaldos(id))).status).toBe(403);
    });

    it('sin token: 401', async () => {
      const id = await crearEmpleado(pool, a.id);
      const r = await request(ctx.app).get(`/api${rutaSaldos(id)}`);
      expect(r.status).toBe(401);
      expect(r.body.codigo).toBe('NO_AUTENTICADO');
    });

    it('un id que no existe: 404', async () => {
      const r = await ctx.como(a.rrhh).get(rutaSaldos(ID_INEXISTENTE));
      expect(r.status).toBe(404);
      expect(r.body).toEqual({ codigo: 'NO_ENCONTRADO', mensaje: 'Empleado no encontrado' });
      const ana = await nuevoEmpleado(pool, a.id);
      expect((await ctx.como(ana).get(rutaSaldos(ID_INEXISTENTE))).status).toBe(404);
    });

    it('un id mal formado: 404, no un error del servidor', async () => {
      const r = await ctx.como(a.rrhh).get(rutaSaldos('123'));
      expect(r.status).toBe(404);
      expect(r.body.codigo).toBe('NO_ENCONTRADO');
    });

    it('una empresa sin tipo de prestaciones activo recibe una lista vacía', async () => {
      const c = await prepararEmpresa(pool);
      const id = await crearEmpleado(pool, c.id);
      await pool.query('UPDATE tipo_anticipo SET activo = FALSE WHERE id = $1', [c.tipoId]);
      const r = await ctx.como(c.rrhh).get(rutaSaldos(id));
      expect(r.status).toBe(200);
      expect(r.body).toEqual([]);
    });
  });

  describe('integración con CU-01: el tope y el recálculo vienen del servicio real', () => {
    it('empleado nuevo: la solicitud usa el tope calculado, y al enviarla se compromete el saldo', async () => {
      const c = await prepararEmpresa(pool);
      // Salario 400,00 e ingreso 2023-01-16 → tope 2139,99 (vector del paquete).
      const ana = await nuevoEmpleado(pool, c.id);
      const cliente = ctx.como(ana);
      expect(await filasDeSaldo(pool, ana.empleadoId!)).toHaveLength(0);

      const borrador = await cliente.post('/solicitudes', {
        tipoId: c.tipoId,
        causal: 'SALUD',
        montoSolicitado: '3000.00',
      });
      expect(borrador.status).toBe(201);
      expect(borrador.body).toMatchObject({
        montoAprobable: '2139.99',
        montoAjustado: true,
        saldo: { garantiaAcumulada: '2853.33', tope: '2139.99', montoDisponible: '2139.99' },
      });

      const enviada = await solicitudEnviada(cliente, c.tipoId, '500.00');
      expect(enviada.status).toBe(200);
      expect(enviada.body).toMatchObject({ estado: 'EN_REVISION', montoAprobable: '500.00' });

      // CU-01 pide el recálculo a CU-03 sin esperarlo: se espera a que llegue a la base.
      let guardado = '';
      for (let intento = 0; intento < 40 && guardado !== '500.00'; intento++) {
        guardado = (await filasDeSaldo(pool, ana.empleadoId!))[0]?.monto_comprometido ?? '';
        if (guardado !== '500.00') await new Promise((r) => setTimeout(r, 50));
      }
      expect(guardado).toBe('500.00');

      const saldos = await cliente.get(`/empleados/${ana.empleadoId}/saldos`);
      expect(saldos.body[0]).toMatchObject({
        tope: '2139.99',
        montoComprometido: '500.00',
        montoDisponible: '1639.99',
      });
    });

    it('un empleado con el tope consumido no puede enviar (saldo cero, RN-05)', async () => {
      const c = await prepararEmpresa(pool);
      const ana = await nuevoEmpleado(pool, c.id);
      await pool.query(
        'UPDATE empleado SET salario_integral = 500, fecha_ingreso = $2 WHERE id = $1',
        [ana.empleadoId, GARANTIA_1000.fechaIngreso],
      );
      await insertarSolicitud(pool, {
        empresaId: c.id,
        empleadoId: ana.empleadoId!,
        tipoId: c.tipoId,
        estado: 'PAGADA',
        monto: '750.00',
      });
      const r = await ctx.como(ana).post('/solicitudes', {
        tipoId: c.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      expect(r.status).toBe(422);
      expect(r.body.codigo).toBe('SALDO_CERO');
    });
  });
});
