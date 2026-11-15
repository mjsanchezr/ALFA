import type { ComunicadoEnviado, ComunicadoRecibido, Paginado } from '@alfa/shared';
import { api } from '../../shared/api/cliente';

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
