// Cliente de la API del módulo Notificaciones: avisos del usuario y comunicados de RRHH.
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
// Lo usan las pantallas de paginas/ y el Layout (contador de avisos).
import type { Notificacion, Paginado, ComunicadoEnviado, ComunicadoRecibido } from '@alfa/shared';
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

/**
 * GET /notificaciones: avisos del usuario en sesión (20 por página si no se indica otro tamaño).
 *
 * Secuencia: [NOT-05.02] recorrido «Listar los avisos de las solicitudes» (GET
 *   /api/notificaciones), paso 2 de 10.
 *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-05.01 frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones)
 *   Después: NOT-05.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarNotificaciones()» en Notificaciones.
 */
export function listarNotificaciones(f: FiltrosAvisos = {}) {
  // Solo se envía "leida" si hay filtro: sin valor la API devuelve leídos y no leídos.
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.leida !== undefined) q.set('leida', String(f.leida));
  return api<PaginaDeAvisos>(`/notificaciones?${q}`);
}

/**
 * PATCH /notificaciones/:id/leida
 *
 * Secuencia: [NOT-06.02] recorrido «Marcar el aviso como leído» (PATCH
 *   /api/notificaciones/:id/leida), paso 2 de 9.
 *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-06.01 frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:136 (marcarLeida)
 *   Después: NOT-06.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: marcarNotificacionLeida()» en Notificaciones.
 */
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
// Secuencia: [NOT-02.02] recorrido «Listar las notificaciones enviadas» (GET /api/comunicados),
//   paso 2 de 12.
//   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
//   Antes:   NOT-02.01 frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:229 (cargar)
//   Después: NOT-02.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: listarComunicadosEnviados()» en
//   NotificacionesRrhh.
export const listarComunicadosEnviados = (pagina = 1) =>
  api<Paginado<ComunicadoEnviado>>(`/comunicados?pagina=${pagina}&tamanoPagina=20`);

/** POST /comunicados: lo recibe todo el personal de la empresa. */
// [CREAR NOTIFICACIÓN (ARRASTRE) - PASO 2 CLIENTE API] -> SALTA A: `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.post('/', ...)`)
// Secuencia: [NOT-01.02] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
//   paso 2 de 13.
//   Historia Crear notificación (Gestión de notificaciones, primer Sprint).
//   Antes:   NOT-01.01 frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:264 (crear)
//   Después: NOT-01.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: crearComunicado()» en NotificacionesRrhh.
export const crearComunicado = (datos: DatosComunicado) =>
  api<ComunicadoEnviado>('/comunicados', { method: 'POST', body: JSON.stringify(datos) });

/** PUT /comunicados/:id: corrige título o mensaje; el personal ve la versión nueva. */
// [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 2 CLIENTE API] Viene de `NotificacionesRrhh.tsx` (`modificar`).
// Envía PUT /api/comunicados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.put('/:id', ...)`).
// Secuencia: [NOT-07.02] recorrido «Guardar los cambios de la notificación» (PUT
//   /api/comunicados/:id), paso 2 de 17.
//   Historia Modificar notificación (Gestión de notificaciones, segundo Sprint).
//   Antes:   NOT-07.01 frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:291 (modificar)
//   Después: NOT-07.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: modificarComunicado()» en NotificacionesRrhh.
export const modificarComunicado = (id: string, cambios: Partial<DatosComunicado>) =>
  api<ComunicadoEnviado>(`/comunicados/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** DELETE /comunicados/:id: deja de verse en la bandeja del personal. */
// [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 2 CLIENTE API] Viene de `NotificacionesRrhh.tsx` (`eliminar`).
// Envía DELETE /api/comunicados/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`r.delete('/:id', ...)`).
// Secuencia: [NOT-08.02] recorrido «Eliminar la notificación» (DELETE /api/comunicados/:id), paso 2
//   de 15.
//   Historia Eliminar notificación (Gestión de notificaciones, segundo Sprint).
//   Antes:   NOT-08.01 frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:314 (eliminar)
//   Después: NOT-08.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: eliminarComunicado()» en NotificacionesRrhh.
export const eliminarComunicado = (id: string) =>
  api<void>(`/comunicados/${id}`, { method: 'DELETE' });

/**
 * GET /comunicados/recibidos: lo que RRHH envió al usuario en sesión (10 por página).
 *
 * Secuencia: [NOT-03.02] recorrido «Listar las notificaciones recibidas» (GET
 *   /api/comunicados/recibidos), paso 2 de 10.
 *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-03.01 frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32 (ComunicadosRecibidos)
 *   Después: NOT-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarComunicadosRecibidos()» en
 *   ComunicadosRecibidos.
 */
export const listarComunicadosRecibidos = (pagina = 1) =>
  api<PaginaDeComunicados>(`/comunicados/recibidos?pagina=${pagina}&tamanoPagina=10`);

/**
 * PATCH /comunicados/:id/leido
 *
 * Secuencia: [NOT-04.02] recorrido «Marcar la notificación como leída» (PATCH
 *   /api/comunicados/:id/leido), paso 2 de 10.
 *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-04.01 frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:62 (marcarLeido)
 *   Después: NOT-04.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: marcarComunicadoLeido()» en
 *   ComunicadosRecibidos.
 */
export const marcarComunicadoLeido = (id: string) =>
  api<ComunicadoRecibido>(`/comunicados/${id}/leido`, { method: 'PATCH' });
