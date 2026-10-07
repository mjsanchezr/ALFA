import type { Empleado, SaldoDisponible } from '@alfa/shared';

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

export const COLUMNAS_SALDO = `empleado_id, tipo_id, garantia_acumulada, tope, monto_anticipado,
  monto_comprometido, monto_disponible, fecha_calculo`;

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
