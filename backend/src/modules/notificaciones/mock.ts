import { EVENTOS_DOMINIO, type EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type {
  ServicioNotificaciones,
  ParametrosListarNotificaciones,
  ResultadoNotificaciones,
  ParametrosMarcarLeida,
  Notificacion,
} from './contrato';

/**
 * Implementación en memoria del contrato de CU-04, para que CU-01 pruebe sus
 * eventos sin PostgreSQL ni pg-boss. `recibidos` guarda lo que llega por el bus.
 */
export class ServicioNotificacionesMock implements ServicioNotificaciones {
  public notificaciones: Notificacion[] = [];
  public recibidos: Array<EventoSolicitud & { solicitudId: string }> = [];

  registrarSuscriptores(bus: BusDeEventos): void {
    for (const evento of EVENTOS_DOMINIO) {
      bus.suscribir(evento, (e: EventoSolicitud) => {
        this.recibidos.push({ ...e, evento, solicitudId: e.solicitudId });
      });
    }
  }

  async listarPorUsuario(params: ParametrosListarNotificaciones): Promise<ResultadoNotificaciones> {
    const propias = this.notificaciones.filter(
      (n) =>
        n.usuarioId === params.usuarioId &&
        (params.leida === undefined || n.leida === params.leida),
    );
    const datos = propias.slice(params.offset, params.offset + params.tamanoPagina);
    return {
      datos,
      total: propias.length,
      noLeidas: this.notificaciones.filter((n) => n.usuarioId === params.usuarioId && !n.leida)
        .length,
    };
  }

  async marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion> {
    const notificacion = this.notificaciones.find(
      (n) => n.id === params.id && n.usuarioId === params.usuarioId,
    );
    if (!notificacion) throw new Error('Notificación no encontrada o no pertenece al usuario');
    notificacion.leida = true;
    return notificacion;
  }
}
