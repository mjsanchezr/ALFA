/**
 * Llamadas a la API de solicitudes de anticipo (CU-01): crear, editar, adjuntar soportes, enviar,
 * decidir y confirmar el pago. Las usan las pantallas de `paginas/`; todas pasan por `api()`,
 * que agrega el token y traduce los errores. Los montos viajan como texto ("1500.50") para no perder céntimos.
 *
 * Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
 *   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
 */
import type {
  CanalPago,
  CodigoTipoAnticipo,
  EstadoSolicitud,
  InstruccionDePago,
  Paginado,
  SolicitudConVistaPrevia,
  SolicitudDeAnticipo,
  SoporteDocumental,
  TipoSoporte,
} from '@alfa/shared';
import { api, ErrorDeApi, sesion } from '../../shared/api/cliente';

/** Un documento de soporte adjunto a la solicitud. Responsable del módulo: Mario Sánchez. */
export type Soporte = SoporteDocumental;

/** La solicitud completa: sus soportes y, si ya se aprobó, la instrucción de pago. */
export type DetalleSolicitud = SolicitudDeAnticipo & {
  soportes: Soporte[];
  instruccionPago: InstruccionDePago | null;
};

/** Filtros del listado; sin `estado` trae todas las visibles para el rol. */
export interface FiltrosSolicitudes {
  estado?: EstadoSolicitud;
  pagina?: number;
  tamanoPagina?: number;
  /** Filtros que la API ya acepta (RRHH, Tesorería y Finanzas): tipo, empleado y fechas. */
  tipoId?: string;
  empleadoId?: string;
  desde?: string;
  hasta?: string;
}

/** `GET /solicitudes`: lista paginada (por defecto página 1, 20 por página). */
// [HU 2 SPRINT 2 - PASO 2 CLIENTE API] Viene de `ConsultarSolicitudes.tsx` (o `Solicitudes.tsx`).
// Envía GET /api/solicitudes con token JWT -> SALTA A: `backend/src/app.ts` (middleware `autenticar`)
// -> `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.get('/', ...)`).
// Secuencia: [SOL-11.02] recorrido «Listar las solicitudes» (GET /api/solicitudes), paso 2 de 18.
//   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
//   Antes:   SOL-11.01 frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:112 (useSolicitudesEnCurso)
//   Antes:   SOL-11.01 frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes) y 1 más
//   Después: SOL-11.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: listarSolicitudes()» en Solicitudes.
export function listarSolicitudes(f: FiltrosSolicitudes = {}) {
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.estado) q.set('estado', f.estado);
  if (f.tipoId) q.set('tipoId', f.tipoId);
  if (f.empleadoId) q.set('empleadoId', f.empleadoId);
  if (f.desde) q.set('desde', f.desde);
  if (f.hasta) q.set('hasta', f.hasta);
  return api<Paginado<SolicitudDeAnticipo>>(`/solicitudes?${q}`);
}

/**
 * `GET /solicitudes/:id`: el detalle con soportes e instrucción de pago.
 *
 * Secuencia: [SOL-12.02] recorrido «Ver el detalle de la solicitud» (GET /api/solicitudes/:id),
 *   paso 2 de 18.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-12.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:121 (recargar)
 *   Después: SOL-12.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: obtenerSolicitud()» en DetalleSolicitud.
 */
export const obtenerSolicitud = (id: string) => api<DetalleSolicitud>(`/solicitudes/${id}`);

/**
 * `POST /solicitudes`: crea la solicitud en BORRADOR y devuelve la vista previa del cálculo.
 *
 * Secuencia: [SOL-01.02] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 2 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.01 frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:92 (guardar)
 *   Después: SOL-01.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: crearSolicitud()» en NuevaSolicitud.
 */
export const crearSolicitud = (datos: {
  tipoId: string;
  causal: string;
  montoSolicitado: string;
}) => api<SolicitudConVistaPrevia>('/solicitudes', { method: 'POST', body: JSON.stringify(datos) });

/**
 * `PATCH /solicitudes/:id`: cambia causal o monto mientras sea BORRADOR.
 *
 * Secuencia: [SOL-02.02] recorrido «Cambiar el monto del borrador» (PATCH /api/solicitudes/:id),
 *   paso 2 de 25.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-02.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:636 (guardar)
 *   Después: SOL-02.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: editarSolicitud()» en AccionesBorrador.
 */
export const editarSolicitud = (
  id: string,
  cambios: { causal?: string; montoSolicitado?: string },
) =>
  api<SolicitudConVistaPrevia>(`/solicitudes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  });

/**
 * `POST /solicitudes/:id/soportes`: sube un archivo como `multipart/form-data` (no se envía JSON).
 *
 * Secuencia: [SOL-03.02] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   2 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:490 (subir)
 *   Después: SOL-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: adjuntarSoporte()» en Soportes.
 */
export function adjuntarSoporte(id: string, tipo: TipoSoporte, archivo: File) {
  const datos = new FormData();
  datos.set('tipo', tipo);
  datos.set('archivo', archivo);
  return api<Soporte>(`/solicitudes/${id}/soportes`, { method: 'POST', body: datos });
}

/**
 * `DELETE /solicitudes/:id/soportes/:soporteId`.
 *
 * Secuencia: [SOL-04.02] recorrido «Quitar un soporte» (DELETE
 *   /api/solicitudes/:id/soportes/:soporteId), paso 2 de 15.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-04.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446 (Soportes)
 *   Después: SOL-04.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: quitarSoporte()» en Soportes.
 */
export const quitarSoporte = (id: string, soporteId: string) =>
  api<void>(`/solicitudes/${id}/soportes/${soporteId}`, { method: 'DELETE' });

/** Descarga el soporte descifrado (la API exige el token, por eso no basta un enlace). */
// Usa `fetch` directo porque `api()` espera JSON y aquí la respuesta es un archivo; replica su manejo de errores.
// Secuencia: [SOL-08.02] recorrido «Descargar un soporte» (GET
//   /api/solicitudes/:id/soportes/:soporteId), paso 2 de 17.
//   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
//   Antes:   SOL-08.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:472 (descargar)
//   Después: SOL-08.03 backend/src/shared/middleware/autenticacion.ts:77 (autenticar), por HTTP
// Diagramas: árbol de React (18), figura como «→ api: descargarSoporte()» en Soportes.
export async function descargarSoporte(id: string, soporteId: string): Promise<Blob> {
  const token = sesion.obtenerToken();
  const r = await fetch(`/api/solicitudes/${id}/soportes/${soporteId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!r.ok) {
    const error = (await r.json().catch(() => ({}))) as { codigo?: string; mensaje?: string };
    throw new ErrorDeApi(r.status, error.codigo ?? 'ERROR', error.mensaje ?? `Error ${r.status}`);
  }
  return r.blob();
}

/**
 * `POST /solicitudes/:id/enviar`: pasa de BORRADOR a ENVIADA.
 *
 * Secuencia: [SOL-05.02] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso 2
 *   de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:665 (enviar)
 *   Después: SOL-05.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: enviarSolicitud()» en AccionesBorrador.
 */
export const enviarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/enviar`, { method: 'POST' });

/**
 * `POST /solicitudes/:id/cancelar`: pasa a CANCELADA.
 *
 * Secuencia: [SOL-06.02] recorrido «Descartar o cancelar la solicitud» (POST
 *   /api/solicitudes/:id/cancelar), paso 2 de 40.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-06.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   SOL-06.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:678 (descartar)
 *   Después: SOL-06.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: cancelarSolicitud()» en AccionesBorrador,
 *   DetalleSolicitud.
 */
export const cancelarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/cancelar`, { method: 'POST' });

/** Decisión de RRHH: aprobar (con el canal de pago) o rechazar (con motivo obligatorio). */
export type Decision =
  { decision: 'APROBAR'; canalPago: CanalPago } | { decision: 'RECHAZAR'; motivo: string };

/**
 * `PATCH /solicitudes/:id/decision`: APROBADA o RECHAZADA.
 *
 * Secuencia: [SOL-07.02] recorrido «Aprobar o rechazar la solicitud» (PATCH
 *   /api/solicitudes/:id/decision), paso 2 de 48.
 *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-07.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:807 (DecisionRrhh)
 *   Después: SOL-07.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: decidirSolicitud()» en DecisionRrhh.
 */
export const decidirSolicitud = (id: string, d: Decision) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/decision`, {
    method: 'PATCH',
    body: JSON.stringify(d),
  });

/** Lo que registra Tesorería: pago realizado (con referencia y fecha) o una incidencia. */
export type ConfirmacionPago =
  | { resultado: 'PAGADO'; referenciaPago: string; fechaPago: string }
  | { resultado: 'INCIDENCIA'; incidencia: string };

/** `POST /solicitudes/:id/confirmacion-pago`: pasa a PAGADA o deja registrada la incidencia. */
// [HU 1 SPRINT 2: PAGAR SOLICITUD - PASO 2 CLIENTE API] Viene de `DetalleSolicitud.tsx` (`InstruccionPago`).
// Envía POST /api/solicitudes/:id/confirmacion-pago -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.post('/:id/confirmacion-pago', ...)`).
// Secuencia: [SOL-09.02] recorrido «Confirmar el pago» (POST
//   /api/solicitudes/:id/confirmacion-pago), paso 2 de 41.
//   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
//   Antes:   SOL-09.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895 (InstruccionPago)
//   Después: SOL-09.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: confirmarPago()» en InstruccionPago.
export const confirmarPago = (id: string, datos: ConfirmacionPago) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/confirmacion-pago`, {
    method: 'POST',
    body: JSON.stringify(datos),
  });

/**
 * Historia «Consultar solicitudes» (Brief v1.1): totales por estado y por tipo con los mismos
 * filtros de la lista. Reemplaza al dashboard de reportes.
 */
export interface TiemposSolicitudes {
  /** Promedio de horas entre el envío y la decisión de RRHH; null si no hay decididas. */
  respuestaHoras: number | null;
  pagoHoras: number | null;
  totalHoras: number | null;
  decididas: number;
  decididasEn48h: number;
  pendientes: number;
  pendientesMasDe48h: number;
}

/**
 * Totales de la consulta de solicitudes: cantidad y monto por estado y por tipo de anticipo, más
 * los tiempos de respuesta.
 */
export interface TotalesSolicitudes {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: string }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: string }[];
  tiempos: TiemposSolicitudes;
}

/**
 * Descarga un archivo de la API (CSV, PDF) con el token de la sesión.
 *
 * Secuencia: [SOL-10.03] recorrido «Descargar la constancia del pago» (GET
 *   /api/solicitudes/:id/constancia), paso 3 de 31.
 *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-10.02 frontend/src/modules/solicitudes/api.ts:321 (descargarConstancia)
 *   Después: SOL-10.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar), por HTTP
 *   También es [SOL-14.03] «Exportar la consulta a Excel».
 */
async function descargar(ruta: string): Promise<{ blob: Blob; nombre: string | null }> {
  const token = sesion.obtenerToken();
  const r = await fetch(`/api${ruta}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!r.ok) {
    const error = (await r.json().catch(() => ({}))) as { codigo?: string; mensaje?: string };
    throw new ErrorDeApi(r.status, error.codigo ?? 'ERROR', error.mensaje ?? `Error ${r.status}`);
  }
  const disposicion = r.headers.get('Content-Disposition') ?? '';
  const nombre = /filename\*=UTF-8''([^;]+)/.exec(disposicion)?.[1];
  return { blob: await r.blob(), nombre: nombre ? decodeURIComponent(nombre) : null };
}

/**
 * Entrega el archivo al navegador como descarga.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:228 (exportar)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895 (InstruccionPago)
 *   Antes:   frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:99 (exportar)
 */
export function guardarArchivo(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

/** Historia «Consultar solicitudes»: la lista filtrada como CSV para Excel. */
// [HU 2 SPRINT 2: EXPORTAR A EXCEL - PASO 2 CLIENTE API] Viene de `ConsultarSolicitudes.tsx` (`exportar`).
// Envía GET /api/solicitudes/exportar -> SALTA A: `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.get('/exportar', ...)`).
// Secuencia: [SOL-14.02] recorrido «Exportar la consulta a Excel» (GET /api/solicitudes/exportar),
//   paso 2 de 26.
//   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
//   Antes:   SOL-14.01 frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:228 (exportar)
//   Antes:   SOL-14.01 frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:99 (exportar)
//   Después: SOL-14.03 frontend/src/modules/solicitudes/api.ts:266 (descargar)
export async function exportarSolicitudes(
  f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'> = {},
): Promise<{ blob: Blob; nombre: string }> {
  const { blob, nombre } = await descargar(`/solicitudes/exportar${consultaDe(f)}`);
  return { blob, nombre: nombre ?? 'solicitudes.csv' };
}

/** Constancia en PDF de un anticipo pagado. */
// [HU 1 SPRINT 2: CONSTANCIA PDF - PASO 2 CLIENTE API] Viene de `DetalleSolicitud.tsx`.
// Envía GET /api/solicitudes/:id/constancia -> SALTA A: `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.get('/:id/constancia', ...)`).
// Secuencia: [SOL-10.02] recorrido «Descargar la constancia del pago» (GET
//   /api/solicitudes/:id/constancia), paso 2 de 31.
//   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
//   Antes:   SOL-10.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895 (InstruccionPago)
//   Después: SOL-10.03 frontend/src/modules/solicitudes/api.ts:266 (descargar)
export async function descargarConstancia(id: string): Promise<{ blob: Blob; nombre: string }> {
  const { blob, nombre } = await descargar(`/solicitudes/${id}/constancia`);
  return { blob, nombre: nombre ?? `constancia-${id.slice(0, 8)}.pdf` };
}

/**
 * Convierte los filtros (estado, tipo, empleado y fechas) en la cadena de consulta de la URL,
 * dejando fuera los que están vacíos.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/api.ts:306 (exportarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/api.ts:352 (obtenerTotales)
 */
function consultaDe(f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'>): string {
  const q = new URLSearchParams();
  if (f.estado) q.set('estado', f.estado);
  if (f.tipoId) q.set('tipoId', f.tipoId);
  if (f.empleadoId) q.set('empleadoId', f.empleadoId);
  if (f.desde) q.set('desde', f.desde);
  if (f.hasta) q.set('hasta', f.hasta);
  const consulta = q.toString();
  return consulta ? `?${consulta}` : '';
}

// [HU 2 SPRINT 2: TOTALES Y TIEMPOS - PASO 2 CLIENTE API] Viene de `ConsultarSolicitudes.tsx`.
// Envía GET /api/solicitudes/totales -> SALTA A: `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.get('/totales', ...)`).
// Secuencia: [SOL-13.02] recorrido «Ver los totales con filtros» (GET /api/solicitudes/totales),
//   paso 2 de 18.
//   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
//   Antes:   SOL-13.01 frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
//   Después: SOL-13.03 frontend/src/shared/api/cliente.ts:97 (api)
export const obtenerTotales = (f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'> = {}) =>
  api<TotalesSolicitudes>(`/solicitudes/totales${consultaDe(f)}`);
