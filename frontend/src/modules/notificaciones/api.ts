// Cliente de la API del módulo Notificaciones: avisos del usuario, comunicados de RRHH y dashboard de reportes.
// Lo usan las pantallas de paginas/ y el Layout (contador de avisos).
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
/** Página de avisos más el total de no leídos de todo el usuario (no solo de la página). */
export type PaginaDeAvisos = Paginado<Notificacion> & { noLeidas: number };

/** Filtros de la bandeja de avisos; todos son opcionales. */
export interface FiltrosAvisos {
  pagina?: number;
  tamanoPagina?: number;
  /** false: solo los no leídos; true: solo los leídos; sin valor: todos. */
  leida?: boolean;
}

/** GET /notificaciones: avisos del usuario en sesión (20 por página si no se indica otro tamaño). */
export function listarNotificaciones(f: FiltrosAvisos = {}) {
  // Solo se envía "leida" si hay filtro: sin valor la API devuelve leídos y no leídos.
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.leida !== undefined) q.set('leida', String(f.leida));
  return api<PaginaDeAvisos>(`/notificaciones?${q}`);
}

/** PATCH /notificaciones/:id/leida */
export const marcarNotificacionLeida = (id: string) =>
  api<Notificacion>(`/notificaciones/${id}/leida`, { method: 'PATCH' });

// --- Notificaciones de RRHH (comunicados) ---

/**
 * Épica Gestión de notificaciones (Brief v1.1): notificaciones de RRHH para todo el personal.
 * Responsable: José Berroterán.
 */
export type PaginaDeComunicados = Paginado<ComunicadoRecibido> & { noLeidos: number };

/** Contenido de un comunicado de RRHH. */
export interface DatosComunicado {
  titulo: string;
  mensaje: string;
}

/** GET /comunicados: los que envió RRHH, con cuántas personas los recibieron y leyeron. */
// [CONSULTAR NOTIFICACIÓN (ARRASTRE) - PASO 2 CLIENTE API] -> SALTA A: `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.get('/', ...)`)
export const listarComunicadosEnviados = (pagina = 1) =>
  api<Paginado<ComunicadoEnviado>>(`/comunicados?pagina=${pagina}&tamanoPagina=20`);

/** POST /comunicados: lo recibe todo el personal de la empresa. */
// [CREAR NOTIFICACIÓN (ARRASTRE) - PASO 2 CLIENTE API] -> SALTA A: `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.post('/', ...)`)
export const crearComunicado = (datos: DatosComunicado) =>
  api<ComunicadoEnviado>('/comunicados', { method: 'POST', body: JSON.stringify(datos) });

/** PUT /comunicados/:id: corrige título o mensaje; el personal ve la versión nueva. */
// [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 2 CLIENTE API] Viene de `NotificacionesRrhh.tsx` (`modificar`).
// Envía PUT /api/comunicados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.put('/:id', ...)`).
export const modificarComunicado = (id: string, cambios: Partial<DatosComunicado>) =>
  api<ComunicadoEnviado>(`/comunicados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** DELETE /comunicados/:id: deja de verse en la bandeja del personal. */
// [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 2 CLIENTE API] Viene de `NotificacionesRrhh.tsx` (`eliminar`).
// Envía DELETE /api/comunicados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.delete('/:id', ...)`).
export const eliminarComunicado = (id: string) =>
  api<void>(`/comunicados/${id}`, { method: 'DELETE' });

/** GET /comunicados/recibidos: lo que RRHH envió al usuario en sesión (10 por página). */
export const listarComunicadosRecibidos = (pagina = 1) =>
  api<PaginaDeComunicados>(`/comunicados/recibidos?pagina=${pagina}&tamanoPagina=10`);

/** PATCH /comunicados/:id/leido */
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

/** Indica si el rol puede abrir el dashboard; las pantallas lo usan para mostrar u ocultar el enlace. */
export const puedeVerDashboard = (rol: Rol) => ROLES_DASHBOARD.includes(rol);

/** La empresa sale del token: no se envía ningún `empresaId` (RN-13). */
// Los montos son textos decimales (Monto) para no perder exactitud con números flotantes.
export const obtenerDashboard = () => api<Dashboard>('/reportes/dashboard');
