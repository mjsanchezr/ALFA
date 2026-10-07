import type { Empleado, Paginado } from '@alfa/shared';
import { api } from './cliente';

/** Llamadas de CU-03 Empleados. Responsable: Miguel Goncalves. */
export interface EmpleadoNuevo {
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegral: string;
  fechaIngreso: string;
}

/** La cédula no se modifica: identifica al empleado dentro de la empresa. */
export type EmpleadoCambios = Partial<Omit<EmpleadoNuevo, 'cedula'>>;

export interface FiltrosEmpleados {
  pagina?: number;
  buscar?: string;
  area?: string;
  activo?: boolean;
}

export function listarEmpleados(filtros: FiltrosEmpleados = {}): Promise<Paginado<Empleado>> {
  const q = new URLSearchParams();
  q.set('pagina', String(filtros.pagina ?? 1));
  q.set('tamanoPagina', '20');
  if (filtros.buscar) q.set('buscar', filtros.buscar);
  if (filtros.area) q.set('area', filtros.area);
  if (filtros.activo !== undefined) q.set('activo', String(filtros.activo));
  return api<Paginado<Empleado>>(`/empleados?${q.toString()}`);
}

export const obtenerEmpleado = (id: string) => api<Empleado>(`/empleados/${id}`);

export const registrarEmpleado = (datos: EmpleadoNuevo) =>
  api<Empleado>('/empleados', { method: 'POST', body: JSON.stringify(datos) });

export const modificarEmpleado = (id: string, cambios: EmpleadoCambios) =>
  api<Empleado>(`/empleados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

export const desactivarEmpleado = (id: string) =>
  api<void>(`/empleados/${id}`, { method: 'DELETE' });
