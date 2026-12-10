/**
 * Capa de datos: guarda el saldo disponible calculado (tabla `saldo_disponible`). Lo usan el alta y
 * la modificación de empleados y el recálculo del saldo.
 *
 * Diagramas: componentes (33), empleados/datos (src > modules > empleados); clases (21), cajas
 *   DatosSaldo, «utility» saldos.
 */

import type { Empleado, SaldoDisponible } from '@alfa/shared';
import type { Consultor } from '../../../shared/db/transaccion';
import { calcularSaldo } from '../dominio/calculo';
import { aSaldo, COLUMNAS_SALDO, type FilaSaldo } from './filas';

/**
 * Datos para calcular y guardar el saldo de un empleado en un tipo de anticipo.
 *
 * Diagramas: clases (21), caja DatosSaldo, fila «Funciones de apoyo», columna «Empleados (CU-03)».
 */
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
 *
 * Secuencia: [EMP-01.17] recorrido «Registrar al empleado» (POST /api/empleados), paso 17 de 28.
 *   Historia Registrar empleado (Gestión de empleados, primer Sprint). Diagrama de secuencia 10,
 *     mensaje 15.
 *   Antes:   EMP-01.16 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Después: EMP-01.18 backend/src/modules/empleados/dominio/calculo.ts:307 (calcularSaldo)
 *   También es [EMP-05.23] «Ver el saldo disponible del empleado»; [EMP-06.24] «Guardar los cambios
 *     del empleado».
 * Diagramas: clases (21), caja «utility» saldos, fila «Funciones de apoyo», columna «Empleados
 *   (CU-03)»; componentes (33), empleados/datos (src > modules > empleados).
 */
export async function guardarSaldo(c: Consultor, datos: DatosSaldo): Promise<SaldoDisponible> {
  // El cálculo (garantía, tope y disponible) es puro y está en dominio/calculo.ts.
  const r = calcularSaldo({
    salarioIntegral: datos.empleado.salarioIntegral,
    fechaIngreso: datos.empleado.fechaIngreso,
    hoy: datos.hoy,
    topePorcentaje: datos.topePorcentaje,
    pagado: datos.pagado ?? '0.00',
    comprometido: datos.comprometido ?? '0.00',
  });
  // Upsert: una sola fila por (empleado, tipo). Si ya existe se actualiza; RETURNING devuelve el saldo guardado.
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
