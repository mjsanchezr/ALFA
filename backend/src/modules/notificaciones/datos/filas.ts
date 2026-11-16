import type { CanalNotificacion, EstadoEnvio, EventoDominio, Notificacion } from '@alfa/shared';

/** Columnas de `notificacion` que expone la bandeja (alias `n`). */
export const COLUMNAS_NOTIFICACION =
  'n.id, n.usuario_id, n.solicitud_id, n.evento, n.canal, n.titulo, n.mensaje, n.estado_envio, n.leida, n.fecha_creacion';

export interface FilaNotificacion {
  id: string;
  usuario_id: string;
  solicitud_id: string | null;
  evento: EventoDominio;
  canal: CanalNotificacion;
  titulo: string;
  mensaje: string;
  estado_envio: EstadoEnvio;
  leida: boolean;
  fecha_creacion: Date;
}

export const aNotificacion = (f: FilaNotificacion): Notificacion => ({
  id: f.id,
  usuarioId: f.usuario_id,
  solicitudId: f.solicitud_id,
  evento: f.evento,
  canal: f.canal,
  titulo: f.titulo,
  mensaje: f.mensaje,
  estadoEnvio: f.estado_envio,
  leida: f.leida,
  fechaCreacion: f.fecha_creacion.toISOString(),
});
