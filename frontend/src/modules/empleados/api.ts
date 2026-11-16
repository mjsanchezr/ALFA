import type { Empleado, Paginado, SaldoDisponible } from '@alfa/shared';
import { api } from '../../shared/api/cliente';

/** Llamadas de CU-03 Empleados. Responsable: Miguel Goncalves. */
export interface EmpleadoNuevo {
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  /** Con dos decimales y punto, como lo espera la API: "1500.50". */
  salarioIntegral: string;
  /** `AAAA-MM-DD`. */
  fechaIngreso: string;
}

/** La cédula identifica al empleado dentro de la empresa: no se modifica. */
export type EmpleadoCambios = Partial<Omit<EmpleadoNuevo, 'cedula'>>;

export interface FiltrosEmpleados {
  /** Cédula o nombre. */
  buscar?: string;
  /** Área exacta. */
  area?: string;
  /** Sin valor, trae activos e inactivos. */
  activo?: boolean;
  pagina?: number;
  tamanoPagina?: number;
}

export function listarEmpleados(f: FiltrosEmpleados = {}) {
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.buscar) q.set('buscar', f.buscar);
  if (f.area) q.set('area', f.area);
  if (f.activo !== undefined) q.set('activo', String(f.activo));
  return api<Paginado<Empleado>>(`/empleados?${q}`);
}

export const obtenerEmpleado = (id: string) => api<Empleado>(`/empleados/${id}`);

export const registrarEmpleado = (datos: EmpleadoNuevo) =>
  api<Empleado>('/empleados', { method: 'POST', body: JSON.stringify(datos) });

export const modificarEmpleado = (id: string, cambios: EmpleadoCambios) =>
  api<Empleado>(`/empleados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** Desactivar no borra nada: el historial del empleado se conserva (RN-14). */
export const desactivarEmpleado = (id: string) =>
  api<void>(`/empleados/${id}`, { method: 'DELETE' });

/** Saldo por tipo de anticipo, recalculado al momento de la consulta (RF-EML-03). */
export const obtenerSaldos = (id: string) => api<SaldoDisponible[]>(`/empleados/${id}/saldos`);
