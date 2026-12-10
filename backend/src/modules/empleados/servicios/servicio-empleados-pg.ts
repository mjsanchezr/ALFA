/**
 * Capa de servicios de CU-03: implementa el contrato público (consulta de empleado y saldo) sobre
 * PostgreSQL. Lo usa CU-01 a través de `deps.empleados` y las rutas para listar saldos.
 *
 * Diagramas: componentes (33), empleados/servicios (src > modules > empleados); clases (21), caja
 *   «control» ServicioEmpleadosPg.
 */

import type { Pool } from 'pg';
import type { Empleado, SaldoDisponible, TipoDeAnticipo } from '@alfa/shared';
import { type Dependencias } from '../../../dependencias';
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';
import { esUuid } from '../../../shared/http/ids';
import type { ServicioEmpleados } from '../contrato';
import {
  aEmpleado,
  aSaldo,
  COLUMNAS_EMPLEADO,
  COLUMNAS_SALDO,
  type FilaEmpleado,
  type FilaSaldo,
} from '../datos/filas';
import { guardarSaldo } from '../datos/saldos';
import { tieneSaldo } from '../dominio/calculo';

/**
 * Cálculos en curso por empleado y tipo (ver `enTurno`). Es de módulo y no de instancia a
 * propósito: la API crea más de una instancia del servicio (la de `dependencias.ts` y la de las
 * rutas) y todas deben turnarse en la misma cola.
 */
const turnos = new Map<string, Promise<void>>();

/**
 * Implementación real del contrato de CU-03 sobre PostgreSQL.
 * Es la que usa CU-01 a través de `deps.empleados`. Toda consulta filtra por la empresa
 * recibida (RN-13); lo pagado y lo comprometido vienen de CU-01 por su contrato.
 *
 * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
 *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules >
 *   empleados).
 */
export class ServicioEmpleadosPg implements ServicioEmpleados {
  /**
   * Recibe el pool de PostgreSQL, una función que entrega los servicios de empresas y de
   * solicitudes, y un reloj que por defecto da la fecha actual.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empleados/rutas/rutas-empleados.ts:35 (crearRutasEmpleados)
   *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
   */
  constructor(
    private readonly db: Pool,
    private readonly deps: () => Pick<Dependencias, 'empresas' | 'solicitudes'>,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /**
   * El empleado de esa empresa o null. Ids que no son UUID no pueden existir y devuelven null.
   *
   * Secuencia: paso común de 12 recorridos. Por ejemplo, [EMP-05.16] «Ver el saldo disponible del
   *   empleado» (GET /api/empleados/:id/saldos), paso 16 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.15 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135 (recalcularSaldo)
   *   Después: EMP-05.17 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
   *   Es el paso [SOL-01.17] [SOL-02.14] [SOL-05.19] [SOL-06.27] [SOL-07.14] [SOL-09.28]
   *     [SOL-10.17] [SOL-11.15] [SOL-12.14] [SOL-14.17] [EMP-05.16] [USU-02.12]. Para seguir otro
   *     recorrido, busca su código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
   */
  async obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null> {
    if (!esUuid(empresaId) || !esUuid(empleadoId)) return null;
    // Se filtra por empresa además de por id: un empleado de otra empresa no se devuelve (RN-13).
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
   *
   * Secuencia: [SOL-01.21] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 21 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
   *     mensaje 22; 05, mensaje 32.
   *   Antes:   SOL-01.20 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472 (saldoBase)
   *   Después: SOL-01.22 backend/src/modules/empleados/datos/filas.ts:93 (aSaldo)
   *   También es [SOL-02.13] «Cambiar el monto del borrador»; [SOL-05.24] «Enviar la solicitud»;
   *     [SOL-07.13] «Aprobar o rechazar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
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
    // Si no hay fila guardada se calcula en este momento (solo para tipos que tienen saldo).
    if (rows[0]) return aSaldo(rows[0]);
    const tipo = await this.deps().empresas.obtenerTipoAnticipo(empresaId, tipoId);
    if (!tipo?.activo || !tieneSaldo(tipo)) return null;
    return this.recalcular(empleado, tipo);
  }

  /**
   * Recalcula el saldo con lo pagado y comprometido actuales; lanza error si el empleado o el tipo no existen.
   *
   * Secuencia: [EMP-05.15] recorrido «Ver el saldo disponible del empleado» (GET
   *   /api/empleados/:id/saldos), paso 15 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.14 backend/src/modules/empleados/dominio/calculo.ts:339 (tieneSaldo)
   *   Después: EMP-05.16 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75 (obtenerEmpleado)
   *   También es [SOL-05.64] «Enviar la solicitud»; [SOL-06.31] «Descartar o cancelar la
   *     solicitud»; [SOL-07.42] «Aprobar o rechazar la solicitud»; [SOL-09.32] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
   */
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
   *
   * Secuencia: [EMP-05.10] recorrido «Ver el saldo disponible del empleado» (GET
   *   /api/empleados/:id/saldos), paso 10 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.09 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   *   Después: EMP-05.11 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134 (listarTiposAnticipo)
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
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
   *
   * Secuencia: paso común de 7 recorridos. Por ejemplo, [EMP-05.19] «Ver el saldo disponible del
   *   empleado» (GET /api/empleados/:id/saldos), paso 19 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.18 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111 (obtenerTipoAnticipo)
   *   Después: EMP-05.20 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:220 (enTurno)
   *   Es el paso [SOL-01.24] [SOL-02.18] [SOL-05.27] [SOL-06.34] [SOL-07.18] [SOL-09.35]
   *     [EMP-05.19]. Para seguir otro recorrido, busca su código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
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

  /**
   * Encola tareas por clave: cada una espera a que termine la anterior de la misma clave.
   * Devuelve el resultado (o error) de la tarea pedida.
   *
   * Secuencia: [EMP-05.20] recorrido «Ver el saldo disponible del empleado» (GET
   *   /api/empleados/:id/saldos), paso 20 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.19 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188 (recalcular)
   *   Después: EMP-05.21 backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:50 (montosPorEmpleado)
   * Diagramas: clases (21), caja «control» ServicioEmpleadosPg, fila «Implementaciones de los
   *   contratos», columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules
   *   > empleados).
   */
  private enTurno<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
    // Cola en memoria por clave: la tarea nueva se encadena después de la última pendiente.
    const anterior = turnos.get(clave) ?? Promise.resolve();
    const actual = anterior.then(tarea);
    // Si una tarea falla, la siguiente igual se ejecuta; el error le llega solo a quien la pidió.
    const cola = actual.then(
      () => undefined,
      () => undefined,
    );
    turnos.set(clave, cola);
    // Se limpia la entrada cuando termina el último turno para que el mapa no crezca sin límite.
    void cola.then(() => {
      if (turnos.get(clave) === cola) turnos.delete(clave);
    });
    return actual;
  }
}
