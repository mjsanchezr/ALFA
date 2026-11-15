import type { Pool } from 'pg';
import type { Empleado, SaldoDisponible, TipoDeAnticipo } from '@alfa/shared';
import { type Dependencias } from '../../../dependencias';
import { type Consultor } from '../../../shared/db/transaccion';
import { esUuid } from '../../../shared/http/ids';
import { calcularSaldo, hoyEnCaracas } from '../dominio/calculo';
import type { ServicioEmpleados } from '../contrato';
import {
  aEmpleado,
  aSaldo,
  COLUMNAS_EMPLEADO,
  COLUMNAS_SALDO,
  type FilaEmpleado,
  type FilaSaldo,
} from '../datos/filas';

/** Datos para calcular y guardar el saldo de un empleado en un tipo de anticipo. */
export interface DatosSaldo {
  empresaId: string;
  empleado: Pick<Empleado, 'id' | 'salarioIntegral' | 'fechaIngreso'>;
  tipoId: string;
  /** `tipo.topePorcentaje`; `null` usa el 75% (RN-02). */
  topePorcentaje: string | null;
  /** Suma de solicitudes pagadas. Por defecto `"0.00"` (empleado recién registrado). */
  pagado?: string;
  /** Suma de solicitudes que comprometen saldo (RN-03). Por defecto `"0.00"`. */
  comprometido?: string;
  /** Fecha de cálculo `AAAA-MM-DD`. */
  hoy: string;
}

/**
 * Calcula el saldo (RN-01 a RN-03) y lo guarda en `saldo_disponible`: crea la fila o actualiza
 * la que ya existe para ese empleado y tipo. Recibe un `Consultor` para poder usarse dentro
 * de la transacción de quien llama (p. ej., el registro de un empleado).
 */
export async function guardarSaldo(c: Consultor, datos: DatosSaldo): Promise<SaldoDisponible> {
  const r = calcularSaldo({
    salarioIntegral: datos.empleado.salarioIntegral,
    fechaIngreso: datos.empleado.fechaIngreso,
    hoy: datos.hoy,
    topePorcentaje: datos.topePorcentaje,
    pagado: datos.pagado ?? '0.00',
    comprometido: datos.comprometido ?? '0.00',
  });
  const { rows } = await c.query<FilaSaldo>(
    `INSERT INTO saldo_disponible
       (empresa_id, empleado_id, tipo_id, garantia_acumulada, tope, monto_anticipado,
        monto_comprometido, monto_disponible, fecha_calculo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT (empleado_id, tipo_id) DO UPDATE SET
       garantia_acumulada = EXCLUDED.garantia_acumulada,
       tope = EXCLUDED.tope,
       monto_anticipado = EXCLUDED.monto_anticipado,
       monto_comprometido = EXCLUDED.monto_comprometido,
       monto_disponible = EXCLUDED.monto_disponible,
       fecha_calculo = now()
     RETURNING ${COLUMNAS_SALDO}`,
    [
      datos.empresaId,
      datos.empleado.id,
      datos.tipoId,
      r.garantiaAcumulada,
      r.tope,
      r.montoAnticipado,
      r.montoComprometido,
      r.montoDisponible,
    ],
  );
  return aSaldo(rows[0]);
}

/**
 * Cálculos en curso por empleado y tipo (ver `enTurno`). Es de módulo y no de instancia a
 * propósito: la API crea más de una instancia del servicio (la de `dependencias.ts` y la de las
 * rutas) y todas deben turnarse en la misma cola.
 */
const turnos = new Map<string, Promise<void>>();

/** En el MVP solo el anticipo de prestaciones tiene saldo (RN-01 a RN-03). */
export const tieneSaldo = (tipo: TipoDeAnticipo) => tipo.codigo === 'PRESTACIONES';

/**
 * Implementación real del contrato de CU-03 sobre PostgreSQL.
 * Es la que usa CU-01 a través de `deps.empleados`. Toda consulta filtra por la empresa
 * recibida (RN-13); lo pagado y lo comprometido vienen de CU-01 por su contrato.
 */
export class ServicioEmpleadosPg implements ServicioEmpleados {
  constructor(
    private readonly db: Pool,
    private readonly deps: () => Pick<Dependencias, 'empresas' | 'solicitudes'>,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null> {
    if (!esUuid(empresaId) || !esUuid(empleadoId)) return null;
    const { rows } = await this.db.query<FilaEmpleado>(
      `SELECT ${COLUMNAS_EMPLEADO} FROM empleado WHERE id = $1 AND empresa_id = $2`,
      [empleadoId, empresaId],
    );
    return rows[0] ? aEmpleado(rows[0]) : null;
  }

  /**
   * Saldo precalculado. Si el empleado es válido pero aún no tiene fila para el anticipo de
   * prestaciones, se calcula y se guarda aquí: así CU-01 no recibe `SIN_SALDO` por un
   * empleado que sí puede pedir el anticipo.
   */
  async obtenerSaldo(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible | null> {
    if (!esUuid(tipoId)) return null;
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) return null;
    const { rows } = await this.db.query<FilaSaldo>(
      `SELECT ${COLUMNAS_SALDO} FROM saldo_disponible
        WHERE empresa_id = $1 AND empleado_id = $2 AND tipo_id = $3`,
      [empresaId, empleadoId, tipoId],
    );
    if (rows[0]) return aSaldo(rows[0]);
    const tipo = await this.deps().empresas.obtenerTipoAnticipo(empresaId, tipoId);
    if (!tipo?.activo || !tieneSaldo(tipo)) return null;
    return this.recalcular(empleado, tipo);
  }

  async recalcularSaldo(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible> {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) throw new Error(`El empleado ${empleadoId} no existe en la empresa`);
    const tipo = await this.deps().empresas.obtenerTipoAnticipo(empresaId, tipoId);
    if (!tipo) throw new Error(`El tipo de anticipo ${tipoId} no existe en la empresa`);
    if (!tieneSaldo(tipo)) {
      throw new Error(
        `El tipo de anticipo ${tipo.codigo} no tiene saldo: en el MVP solo hay saldo de prestaciones`,
      );
    }
    return this.recalcular(empleado, tipo);
  }

  /**
   * Recalcula y devuelve el saldo de cada tipo activo de prestaciones de la empresa, para que
   * lo que ve el usuario esté siempre al día (RF-EML-03).
   */
  async listarSaldos(empresaId: string, empleadoId: string): Promise<SaldoDisponible[]> {
    const tipos = await this.deps().empresas.listarTiposAnticipo(empresaId);
    const conSaldo = tipos.filter((t) => t.activo && tieneSaldo(t));
    return Promise.all(conSaldo.map((t) => this.recalcularSaldo(empresaId, empleadoId, t.id)));
  }

  /**
   * Lee lo pagado y lo comprometido de CU-01 y guarda el saldo. Los cálculos del mismo
   * empleado y tipo se turnan, de modo que uno viejo no pise a otro más reciente cuando dos
   * cambios de estado llegan casi a la vez. El turno es en memoria: no retiene conexiones de
   * la base mientras espera (con un bloqueo en la base, varios cálculos a la vez agotarían el pool).
   */
  private recalcular(empleado: Empleado, tipo: TipoDeAnticipo): Promise<SaldoDisponible> {
    return this.enTurno(`${empleado.id}:${tipo.id}`, async () => {
      const montos = await this.deps().solicitudes.montosPorEmpleado(
        empleado.empresaId,
        empleado.id,
        tipo.id,
      );
      return guardarSaldo(this.db, {
        empresaId: empleado.empresaId,
        empleado,
        tipoId: tipo.id,
        topePorcentaje: tipo.topePorcentaje,
        pagado: montos.pagado,
        comprometido: montos.comprometido,
        hoy: hoyEnCaracas(this.ahora()),
      });
    });
  }

  private enTurno<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
    const anterior = turnos.get(clave) ?? Promise.resolve();
    const actual = anterior.then(tarea);
    // Si una tarea falla, la siguiente igual se ejecuta; el error le llega solo a quien la pidió.
    const cola = actual.then(
      () => undefined,
      () => undefined,
    );
    turnos.set(clave, cola);
    void cola.then(() => {
      if (turnos.get(clave) === cola) turnos.delete(clave);
    });
    return actual;
  }
}
