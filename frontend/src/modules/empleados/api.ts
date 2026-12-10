/**
 * Llamadas a la API de empleados (CU-03). Las usan las pantallas de `paginas/` (gestión de RRHH,
 * ficha del empleado y saldo). Todas pasan por `api()`, que agrega el token y traduce los errores.
 *
 * Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
 *   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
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

/**
 * `GET /empleados`: lista paginada (por defecto página 1, 20 por página). Solo envía los filtros con valor.
 *
 * Secuencia: [EMP-03.02] recorrido «Listar los empleados» (GET /api/empleados), paso 2 de 12.
 *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-03.01 frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 *   Antes:   EMP-03.01 frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Después: EMP-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarEmpleados()» en GestionEmpleados.
 */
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

/**
 * `GET /empleados/:id`: la ficha de un empleado.
 *
 * Secuencia: [EMP-04.02] recorrido «Ver los datos de un empleado» (GET /api/empleados/:id), paso 2
 *   de 12.
 *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-04.01 frontend/src/modules/empleados/paginas/MiInformacion.tsx:47 (MiInformacion)
 *   Después: EMP-04.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: obtenerEmpleado()» en MiInformacion.
 */
export const obtenerEmpleado = (id: string) => api<Empleado>(`/empleados/${id}`);

/**
 * `POST /empleados`: da de alta un empleado en la empresa de quien tiene la sesión.
 *
 * Secuencia: [EMP-01.02] recorrido «Registrar al empleado» (POST /api/empleados), paso 2 de 28.
 *   Historia Registrar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-01.01 frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:280 (guardar)
 *   Después: EMP-01.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: registrarEmpleado()» en FormularioEmpleado.
 */
export const registrarEmpleado = (datos: EmpleadoNuevo) =>
  api<Empleado>('/empleados', { method: 'POST', body: JSON.stringify(datos) });

/** `PUT /empleados/:id`: actualiza solo los campos enviados. */
// [HU 5 SPRINT 2: MODIFICAR EMPLEADO - PASO 2 CLIENTE API] Viene de `FormularioEmpleado.tsx` (`guardar`).
// Envía PUT /api/empleados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`r.put('/:id', ...)`).
// Secuencia: [EMP-06.02] recorrido «Guardar los cambios del empleado» (PUT /api/empleados/:id),
//   paso 2 de 34.
//   Historia Modificar empleado (Gestión de empleados, segundo Sprint).
//   Antes:   EMP-06.01 frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:280 (guardar)
//   Después: EMP-06.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: modificarEmpleado()» en FormularioEmpleado.
export const modificarEmpleado = (id: string, cambios: EmpleadoCambios) =>
  api<Empleado>(`/empleados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** Desactivar no borra nada: el historial del empleado se conserva (RN-14). */
// [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 2 CLIENTE API] Viene de `GestionEmpleados.tsx` (`desactivar`).
// Envía DELETE /api/empleados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`r.delete('/:id', ...)`).
// Secuencia: [EMP-07.02] recorrido «Desactivar al empleado» (DELETE /api/empleados/:id), paso 2 de
//   14.
//   Historia Eliminar empleado (Gestión de empleados, segundo Sprint).
//   Antes:   EMP-07.01 frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:325 (desactivar)
//   Después: EMP-07.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: desactivarEmpleado()» en GestionEmpleados.
export const desactivarEmpleado = (id: string) =>
  api<void>(`/empleados/${id}`, { method: 'DELETE' });

/**
 * Saldo por tipo de anticipo, recalculado al momento de la consulta (RF-EML-03).
 *
 * Secuencia: [EMP-05.02] recorrido «Ver el saldo disponible del empleado» (GET
 *   /api/empleados/:id/saldos), paso 2 de 23.
 *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
 *   Antes:   EMP-05.01 frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51 (SaldoEmpleado)
 *   Después: EMP-05.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: obtenerSaldos()» en SaldoEmpleado.
 */
export const obtenerSaldos = (id: string) => api<SaldoDisponible[]>(`/empleados/${id}/saldos`);
