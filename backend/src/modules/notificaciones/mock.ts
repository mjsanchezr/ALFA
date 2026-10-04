import type { EventoDominio } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type {
  ServicioNotificaciones,
  ParametrosListarNotificaciones,
  ResultadoNotificacionesPaginado,
  ParametrosMarcarLeida,
  Notificacion,
} from './contrato';

export class ServicioNotificacionesMock implements ServicioNotificaciones {
  public notificaciones: Notificacion[] = [];
  public recibidos: Array<{ evento: string; datos?: unknown }> = [];

  registrarSuscriptores(bus: BusDeEventos): void {
    const eventos: EventoDominio[] = [
      'solicitud_en_revision',
      'solicitud_aprobada',
      'solicitud_rechazada',
      'solicitud_cancelada',
      'pago_confirmado',
    ];

    for (const nombreEvento of eventos) {
      bus.suscribir(nombreEvento, async (datos: unknown) => {
        this.recibidos.push({ evento: nombreEvento, datos });
      });
    }
  }

  async listarPorUsuario(params: ParametrosListarNotificaciones): Promise<ResultadoNotificacionesPaginado> {
    const filtradas = this.notificaciones.filter((n) => {
      const matchEmpresa = !params.empresaId || n.empresaId === params.empresaId;
      const matchUsuario = !params.usuarioId || n.usuarioId === params.usuarioId;
      return matchEmpresa && matchUsuario;
    });

    const offset = ((params.pagina || 1) - 1) * (params.limite || 10);
    const items = filtradas.slice(offset, offset + (params.limite || 10));
    const totalNoLeidas = filtradas.filter((n) => !n.leida).length;

    return {
      items,
      total: filtradas.length,
      totalNoLeidas,
    };
  }

  async marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion> {
    const notificacion = this.notificaciones.find(
      (n) =>
        n.id === params.id &&
        (!params.empresaId || n.empresaId === params.empresaId) &&
        (!params.usuarioId || n.usuarioId === params.usuarioId)
    );

    if (!notificacion) {
      throw new Error('Notificación no encontrada o no pertenece al usuario');
    }

    notificacion.leida = true;
    return notificacion;
  }
}