/**
 * Capa de datos: forma de las filas de `empleado` y `saldo_disponible` tal como salen de PostgreSQL
 * (snake_case) y funciones que las convierten a los tipos de la API (camelCase). Las usan los
 * servicios de CU-03.
 *
 * Diagramas: componentes (33), empleados/datos (src > modules > empleados); clases (21), cajas
 *   FilaEmpleado, «utility» filas, FilaSaldo.
 */

import type { Empleado, SaldoDisponible } from '@alfa/shared';

/**
 * Fila de `empleado`; el salario (NUMERIC) llega como texto para no perder céntimos.
 *
 * Diagramas: clases (21), caja FilaEmpleado, fila «Funciones de apoyo», columna «Empleados
 *   (CU-03)».
 */
export interface FilaEmpleado {
  id: string;
  empresa_id: string;
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salario_integral: string;
  fecha_ingreso: string;
  activo: boolean;
}

/** `DATE` se lee como texto `AAAA-MM-DD` para que la zona horaria del servidor no lo mueva. */
export const COLUMNAS_EMPLEADO = `id, empresa_id, cedula, nombre, area, cargo, salario_integral,
  to_char(fecha_ingreso, 'YYYY-MM-DD') AS fecha_ingreso, activo`;

/**
 * Convierte una fila de empleado al tipo que devuelve la API.
 *
 * Secuencia: paso común de 11 recorridos. Por ejemplo, [EMP-01.16] «Registrar al empleado» (POST
 *   /api/empleados), paso 16 de 28.
 *   Historia Registrar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-01.15 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 *   Después: EMP-01.17 backend/src/modules/empleados/datos/saldos.ts:48 (guardarSaldo)
 *   Es el paso [SOL-01.19] [SOL-05.20] [SOL-10.18] [SOL-11.17] [SOL-14.18] [EMP-01.16] [EMP-03.11]
 *     [EMP-04.12] [EMP-05.17] [EMP-06.21] [USU-02.13]. Para seguir otro recorrido, busca su código
 *     con el número siguiente.
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empleados
 *   (CU-03)»; componentes (33), empleados/datos (src > modules > empleados).
 */
export const aEmpleado = (f: FilaEmpleado): Empleado => ({
  id: f.id,
  empresaId: f.empresa_id,
  cedula: f.cedula,
  nombre: f.nombre,
  area: f.area,
  cargo: f.cargo,
  salarioIntegral: f.salario_integral,
  fechaIngreso: f.fecha_ingreso,
  activo: f.activo,
});

/**
 * Fila de `saldo_disponible`: el saldo precalculado de un empleado en un tipo de anticipo.
 *
 * Diagramas: clases (21), caja FilaSaldo, fila «Funciones de apoyo», columna «Empleados (CU-03)».
 */
export interface FilaSaldo {
  empleado_id: string;
  tipo_id: string;
  garantia_acumulada: string;
  tope: string;
  monto_anticipado: string;
  monto_comprometido: string;
  monto_disponible: string;
  fecha_calculo: Date;
}

/** Columnas que se leen de `saldo_disponible` (los montos NUMERIC llegan como texto). */
export const COLUMNAS_SALDO = `empleado_id, tipo_id, garantia_acumulada, tope, monto_anticipado,
  monto_comprometido, monto_disponible, fecha_calculo`;

/**
 * Convierte una fila de saldo al tipo que devuelve la API.
 *
 * Secuencia: [EMP-01.26] recorrido «Registrar al empleado» (POST /api/empleados), paso 26 de 28.
 *   Historia Registrar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-01.25 backend/src/modules/empleados/dominio/calculo.ts:254 (calcularDisponible)
 *   Después: EMP-01.27 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244 (registrarAuditoria)
 *   También es [EMP-06.32] «Guardar los cambios del empleado»; [SOL-01.22] «Guardar el borrador»;
 *     [SOL-02.15] «Cambiar el monto del borrador»; [SOL-05.25] «Enviar la solicitud»; [SOL-07.15]
 *     «Aprobar o rechazar la solicitud».
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empleados
 *   (CU-03)»; componentes (33), empleados/datos (src > modules > empleados).
 */
export const aSaldo = (f: FilaSaldo): SaldoDisponible => ({
  empleadoId: f.empleado_id,
  tipoId: f.tipo_id,
  garantiaAcumulada: f.garantia_acumulada,
  tope: f.tope,
  montoAnticipado: f.monto_anticipado,
  montoComprometido: f.monto_comprometido,
  montoDisponible: f.monto_disponible,
  fechaCalculo: f.fecha_calculo.toISOString(),
});
