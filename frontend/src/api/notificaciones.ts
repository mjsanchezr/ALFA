import type { Notificacion, Paginado } from '@alfa/shared';
import { api } from './cliente';

/** Llamadas de CU-04 Notificaciones. Responsable: José Berroterán. */
export interface BandejaNotificaciones extends Paginado<Notificacion> {
  /** Total de avisos sin leer del usuario (RF-NOT-05). */
  noLeidas: number;
}

export interface FiltrosNotificaciones {
  pagina?: number;
  tamanoPagina?: number;
  leida?: boolean;
}

export function listarNotificaciones(f: FiltrosNotificaciones = {}) {
  const q = new URLSearchParams({
    pagina: String(f.pagina ?? 1),
    tamanoPagina: String(f.tamanoPagina ?? 20),
  });
  if (f.leida !== undefined) q.set('leida', String(f.leida));
  return api<BandejaNotificaciones>(`/notificaciones?${q}`);
}

export const marcarNotificacionLeida = (id: string) =>
  api<Notificacion>(`/notificaciones/${id}/leida`, { method: 'PATCH' });
