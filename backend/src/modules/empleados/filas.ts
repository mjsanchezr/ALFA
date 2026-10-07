import type { Empleado } from '@alfa/shared';

/**
 * Columnas de `empleado` que se devuelven al exterior.
 * `fecha_ingreso` se castea a texto (AAAA-MM-DD) para no depender de la zona
 * horaria del proceso y para que viaje igual que en el tipo `Empleado`.
 * Los NUMERIC los entrega `pg` como string, así que el salario conserva sus
 * dos decimales exactos (RNF-08).
 */
export const COLUMNAS_EMPLEADO =
  'id, empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso::text AS fecha_ingreso, activo';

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
