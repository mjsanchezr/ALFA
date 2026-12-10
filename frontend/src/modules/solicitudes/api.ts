/**
 * Llamadas a la API de solicitudes de anticipo (CU-01): crear, editar, adjuntar soportes, enviar,
 * decidir y confirmar el pago. Las usan las pantallas de `paginas/`; todas pasan por `api()`,
 * que agrega el token y traduce los errores. Los montos viajan como texto ("1500.50") para no perder céntimos.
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

/** `GET /solicitudes/:id`: el detalle con soportes e instrucción de pago. */
export const obtenerSolicitud = (id: string) => api<DetalleSolicitud>(`/solicitudes/${id}`);

/** `POST /solicitudes`: crea la solicitud en BORRADOR y devuelve la vista previa del cálculo. */
export const crearSolicitud = (datos: {
  tipoId: string;
  causal: string;
  montoSolicitado: string;
}) => api<SolicitudConVistaPrevia>('/solicitudes', { method: 'POST', body: JSON.stringify(datos) });

/** `PATCH /solicitudes/:id`: cambia causal o monto mientras sea BORRADOR. */
export const editarSolicitud = (
  id: string,
  cambios: { causal?: string; montoSolicitado?: string },
) =>
  api<SolicitudConVistaPrevia>(`/solicitudes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  });

/** `POST /solicitudes/:id/soportes`: sube un archivo como `multipart/form-data` (no se envía JSON). */
export function adjuntarSoporte(id: string, tipo: TipoSoporte, archivo: File) {
  const datos = new FormData();
  datos.set('tipo', tipo);
  datos.set('archivo', archivo);
  return api<Soporte>(`/solicitudes/${id}/soportes`, { method: 'POST', body: datos });
}

/** `DELETE /solicitudes/:id/soportes/:soporteId`. */
export const quitarSoporte = (id: string, soporteId: string) =>
  api<void>(`/solicitudes/${id}/soportes/${soporteId}`, { method: 'DELETE' });

/** Descarga el soporte descifrado (la API exige el token, por eso no basta un enlace). */
// Usa `fetch` directo porque `api()` espera JSON y aquí la respuesta es un archivo; replica su manejo de errores.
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

/** `POST /solicitudes/:id/enviar`: pasa de BORRADOR a ENVIADA. */
export const enviarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/enviar`, { method: 'POST' });

/** `POST /solicitudes/:id/cancelar`: pasa a CANCELADA. */
export const cancelarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/cancelar`, { method: 'POST' });

/** Decisión de RRHH: aprobar (con el canal de pago) o rechazar (con motivo obligatorio). */
export type Decision =
  { decision: 'APROBAR'; canalPago: CanalPago } | { decision: 'RECHAZAR'; motivo: string };

/** `PATCH /solicitudes/:id/decision`: APROBADA o RECHAZADA. */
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

export interface TotalesSolicitudes {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: string }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: string }[];
  tiempos: TiemposSolicitudes;
}

/** Descarga un archivo de la API (CSV, PDF) con el token de la sesión. */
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

/** Entrega el archivo al navegador como descarga. */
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
export async function exportarSolicitudes(
  f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'> = {},
): Promise<{ blob: Blob; nombre: string }> {
  const { blob, nombre } = await descargar(`/solicitudes/exportar${consultaDe(f)}`);
  return { blob, nombre: nombre ?? 'solicitudes.csv' };
}

/** Constancia en PDF de un anticipo pagado. */
// [HU 1 SPRINT 2: CONSTANCIA PDF - PASO 2 CLIENTE API] Viene de `DetalleSolicitud.tsx`.
// Envía GET /api/solicitudes/:id/constancia -> SALTA A: `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`r.get('/:id/constancia', ...)`).
export async function descargarConstancia(id: string): Promise<{ blob: Blob; nombre: string }> {
  const { blob, nombre } = await descargar(`/solicitudes/${id}/constancia`);
  return { blob, nombre: nombre ?? `constancia-${id.slice(0, 8)}.pdf` };
}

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
export const obtenerTotales = (f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'> = {}) =>
  api<TotalesSolicitudes>(`/solicitudes/totales${consultaDe(f)}`);
