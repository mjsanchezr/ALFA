import type { Notificacion, Paginado } from '@alfa/shared';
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
