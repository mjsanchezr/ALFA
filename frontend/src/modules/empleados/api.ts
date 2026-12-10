/**
 * Llamadas a la API de empleados (CU-03). Las usan las pantallas de `paginas/` (gestión de RRHH,
 * ficha del empleado y saldo). Todas pasan por `api()`, que agrega el token y traduce los errores.
 */
import type { Empleado, Paginado, SaldoDisponible } from '@alfa/shared';
import { api } from '../../shared/api/cliente';

/** Datos para registrar un empleado (`POST /empleados`). Responsable: Miguel Goncalves. */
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

/** Filtros del listado de empleados; todos son opcionales. */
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

/** `GET /empleados`: lista paginada (por defecto página 1, 20 por página). Solo envía los filtros con valor. */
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

/** `GET /empleados/:id`: la ficha de un empleado. */
export const obtenerEmpleado = (id: string) => api<Empleado>(`/empleados/${id}`);

/** `POST /empleados`: da de alta un empleado en la empresa de quien tiene la sesión. */
export const registrarEmpleado = (datos: EmpleadoNuevo) =>
  api<Empleado>('/empleados', { method: 'POST', body: JSON.stringify(datos) });

/** `PUT /empleados/:id`: actualiza solo los campos enviados. */
// [HU 5 SPRINT 2: MODIFICAR EMPLEADO - PASO 2 CLIENTE API] Viene de `FormularioEmpleado.tsx` (`guardar`).
// Envía PUT /api/empleados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`r.put('/:id', ...)`).
export const modificarEmpleado = (id: string, cambios: EmpleadoCambios) =>
  api<Empleado>(`/empleados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** Desactivar no borra nada: el historial del empleado se conserva (RN-14). */
// [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 2 CLIENTE API] Viene de `GestionEmpleados.tsx` (`desactivar`).
// Envía DELETE /api/empleados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`r.delete('/:id', ...)`).
export const desactivarEmpleado = (id: string) =>
  api<void>(`/empleados/${id}`, { method: 'DELETE' });

/** Saldo por tipo de anticipo, recalculado al momento de la consulta (RF-EML-03). */
export const obtenerSaldos = (id: string) => api<SaldoDisponible[]>(`/empleados/${id}/saldos`);
