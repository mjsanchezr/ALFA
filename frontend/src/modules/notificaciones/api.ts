import type {
  Notificacion,
  Paginado,
  ComunicadoEnviado,
  ComunicadoRecibido,
  CodigoTipoAnticipo,
  EstadoSolicitud,
  Monto,
  Rol,
} from '@alfa/shared';
import { api } from '../../shared/api/cliente';

/** Llamadas de CU-04 Notificaciones. Responsable: José Berroterán. */
export type PaginaDeAvisos = Paginado<Notificacion> & { noLeidas: number };

export interface FiltrosAvisos {
  pagina?: number;
  tamanoPagina?: number;
  /** false: solo los no leídos; true: solo los leídos; sin valor: todos. */
  leida?: boolean;
}

export function listarNotificaciones(f: FiltrosAvisos = {}) {
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.leida !== undefined) q.set('leida', String(f.leida));
  return api<PaginaDeAvisos>(`/notificaciones?${q}`);
}

export const marcarNotificacionLeida = (id: string) =>
  api<Notificacion>(`/notificaciones/${id}/leida`, { method: 'PATCH' });

// --- Notificaciones de RRHH (comunicados) ---

/**
 * Épica Gestión de notificaciones (Brief v1.1): notificaciones de RRHH para todo el personal.
 * Responsable: José Berroterán.
 */
export type PaginaDeComunicados = Paginado<ComunicadoRecibido> & { noLeidos: number };

export interface DatosComunicado {
  titulo: string;
  mensaje: string;
}

export const listarComunicadosEnviados = (pagina = 1) =>
  api<Paginado<ComunicadoEnviado>>(`/comunicados?pagina=${pagina}&tamanoPagina=20`);

export const crearComunicado = (datos: DatosComunicado) =>
  api<ComunicadoEnviado>('/comunicados', { method: 'POST', body: JSON.stringify(datos) });

export const modificarComunicado = (id: string, cambios: Partial<DatosComunicado>) =>
  api<ComunicadoEnviado>(`/comunicados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

export const eliminarComunicado = (id: string) =>
  api<void>(`/comunicados/${id}`, { method: 'DELETE' });

export const listarComunicadosRecibidos = (pagina = 1) =>
  api<PaginaDeComunicados>(`/comunicados/recibidos?pagina=${pagina}&tamanoPagina=10`);

export const marcarComunicadoLeido = (id: string) =>
  api<ComunicadoRecibido>(`/comunicados/${id}/leido`, { method: 'PATCH' });

// --- Dashboard de reportes ---

/** Llamadas de CU-04 Reportes. Responsable: José Berroterán. */

/** Una fila del dashboard por estado de la solicitud. */
export interface FilaPorEstado {
  estado: EstadoSolicitud;
  cantidad: number;
  monto: Monto;
}

/** Una fila del dashboard por tipo de anticipo. */
export interface FilaPorTipo {
  codigo: CodigoTipoAnticipo;
  cantidad: number;
  monto: Monto;
}

/** Respuesta de `GET /reportes/dashboard`: el esquema `Dashboard` de docs/api/openapi.yaml. */
export interface Dashboard {
  porEstado: FilaPorEstado[];
  porTipo: FilaPorTipo[];
}

/** Roles que ven el dashboard (matriz de impacto): los mismos que acepta la API. */
const ROLES_DASHBOARD: readonly Rol[] = ['ADMIN_RRHH', 'FINANZAS'];

export const puedeVerDashboard = (rol: Rol) => ROLES_DASHBOARD.includes(rol);

/** La empresa sale del token: no se envía ningún `empresaId` (RN-13). */
export const obtenerDashboard = () => api<Dashboard>('/reportes/dashboard');
