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
import { api, ErrorDeApi, sesion } from './cliente';

/** Llamadas de CU-01 Solicitudes. Responsable: Mario Sánchez. */
export type Soporte = SoporteDocumental;

export type DetalleSolicitud = SolicitudDeAnticipo & {
  soportes: Soporte[];
  instruccionPago: InstruccionDePago | null;
};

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

export const obtenerSolicitud = (id: string) => api<DetalleSolicitud>(`/solicitudes/${id}`);

export const crearSolicitud = (datos: {
  tipoId: string;
  causal: string;
  montoSolicitado: string;
}) => api<SolicitudConVistaPrevia>('/solicitudes', { method: 'POST', body: JSON.stringify(datos) });

export const editarSolicitud = (
  id: string,
  cambios: { causal?: string; montoSolicitado?: string },
) =>
  api<SolicitudConVistaPrevia>(`/solicitudes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  });

export function adjuntarSoporte(id: string, tipo: TipoSoporte, archivo: File) {
  const datos = new FormData();
  datos.set('tipo', tipo);
  datos.set('archivo', archivo);
  return api<Soporte>(`/solicitudes/${id}/soportes`, { method: 'POST', body: datos });
}

export const quitarSoporte = (id: string, soporteId: string) =>
  api<void>(`/solicitudes/${id}/soportes/${soporteId}`, { method: 'DELETE' });

/** Descarga el soporte descifrado (la API exige el token, por eso no basta un enlace). */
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

export const enviarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/enviar`, { method: 'POST' });

export const cancelarSolicitud = (id: string) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/cancelar`, { method: 'POST' });

export type Decision =
  { decision: 'APROBAR'; canalPago: CanalPago } | { decision: 'RECHAZAR'; motivo: string };

export const decidirSolicitud = (id: string, d: Decision) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/decision`, {
    method: 'PATCH',
    body: JSON.stringify(d),
  });

export type ConfirmacionPago =
  | { resultado: 'PAGADO'; referenciaPago: string; fechaPago: string }
  | { resultado: 'INCIDENCIA'; incidencia: string };

export const confirmarPago = (id: string, datos: ConfirmacionPago) =>
  api<DetalleSolicitud>(`/solicitudes/${id}/confirmacion-pago`, {
    method: 'POST',
    body: JSON.stringify(datos),
  });

/**
 * Historia «Consultar solicitudes» (Brief v1.1): totales por estado y por tipo con los mismos
 * filtros de la lista. Reemplaza al dashboard de reportes.
 */
export interface TotalesSolicitudes {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: string }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: string }[];
}

export function obtenerTotales(f: Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'> = {}) {
  const q = new URLSearchParams();
  if (f.estado) q.set('estado', f.estado);
  if (f.tipoId) q.set('tipoId', f.tipoId);
  if (f.empleadoId) q.set('empleadoId', f.empleadoId);
  if (f.desde) q.set('desde', f.desde);
  if (f.hasta) q.set('hasta', f.hasta);
  const consulta = q.toString();
  return api<TotalesSolicitudes>(`/solicitudes/totales${consulta ? `?${consulta}` : ''}`);
}
