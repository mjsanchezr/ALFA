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
  public recibidos: Array<{
    evento: string;
    solicitudId?: string;
    datos?: unknown;
    [key: string]: unknown;
  }> = [];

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
        const payload =
          datos && typeof datos === 'object'
            ? (datos as Record<string, unknown>)
            : {};
        const solicitudObj = payload.solicitud as
          | Record<string, unknown>
          | undefined;

        const solicitudId =
          (payload.solicitudId as string) ||
          (payload.solicitud_id as string) ||
          (solicitudObj?.id as string) ||
          (solicitudObj?.solicitudId as string) ||
          (typeof payload.solicitud === 'string' ? payload.solicitud : undefined) ||
          (payload.id as string);

        this.recibidos.push({
          ...payload,
          evento: nombreEvento,
          solicitudId,
          datos,
        });
      });
    }
  }

  async listarPorUsuario(
    params: ParametrosListarNotificaciones,
  ): Promise<ResultadoNotificacionesPaginado> {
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
        (!params.usuarioId || n.usuarioId === params.usuarioId),
    );

    if (!notificacion) {
      throw new Error('Notificación no encontrada o no pertenece al usuario');
    }

    notificacion.leida = true;
    return notificacion;
  }
}