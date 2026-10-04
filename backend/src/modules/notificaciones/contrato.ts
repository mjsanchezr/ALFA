import type { EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';

/** Nombre de la cola de pg-boss donde se encolan los correos (RF-NOT-06). */
export const COLA_CORREOS = 'correos';

export interface TrabajoCorreo {
  notificacionId: string;
  para: string;
  asunto: string;
  cuerpo: string;
  evento: EventoSolicitud['evento'];
}

export interface Notificacion {
  id: string;
  empresaId: string;
  usuarioId: string;
  solicitudId?: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  creadoEn: Date | string;
}

export interface ParametrosListarNotificaciones {
  empresaId?: string;
  usuarioId?: string;
  pagina: number;
  limite: number;
}

export interface ResultadoNotificacionesPaginado {
  items: Notificacion[];
  total: number;
  totalNoLeidas: number;
}

export interface ParametrosMarcarLeida {
  id: string;
  empresaId?: string;
  usuarioId?: string;
}

/**
 * Contrato de CU-04 Notificaciones + reportes.
 * Responsable: José Berroterán.
 * CU-04 no expone métodos a CU-01: se suscribe a sus eventos en el bus.
 */
export interface ServicioNotificaciones {
  /** Registra los manejadores de los eventos de dominio en el bus. */
  registrarSuscriptores(bus: BusDeEventos): void;

  /** Obtiene la lista paginada de avisos para el usuario y empresa del contexto. */
  listarPorUsuario(
    params: ParametrosListarNotificaciones,
  ): Promise<ResultadoNotificacionesPaginado>;

  /** Marca una notificación específica como leída. */
  marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion>;
}
