/**
 * Capa de datos: forma de las filas de `empleado` y `saldo_disponible` tal como salen de PostgreSQL
 * (snake_case) y funciones que las convierten a los tipos de la API (camelCase). Las usan los
 * servicios de CU-03.
 */

import type { Empleado, SaldoDisponible } from '@alfa/shared';

/** Fila de `empleado`; el salario (NUMERIC) llega como texto para no perder céntimos. */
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

/** Convierte una fila de empleado al tipo que devuelve la API. */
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

/** Fila de `saldo_disponible`: el saldo precalculado de un empleado en un tipo de anticipo. */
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

/** Convierte una fila de saldo al tipo que devuelve la API. */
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
