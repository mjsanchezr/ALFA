import type { EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';

/**
 * Contrato de CU-04 Notificaciones. Los reportes (dashboard) se quitaron en el Sprint 2: los
 * reemplaza «Consultar solicitudes» (`GET /solicitudes/totales`), de CU-01.
 * Responsable: José Berroterán.
 * CU-04 no expone métodos a CU-01: se suscribe a sus eventos en el bus.
 */
export interface ServicioNotificaciones {
  /** Registra los manejadores de los eventos de dominio en el bus. */
  registrarSuscriptores(bus: BusDeEventos): void;
}

/** Nombre de la cola de pg-boss donde se encolan los correos (RF-NOT-06). */
export const COLA_CORREOS = 'correos';

/** Datos de un correo en la cola `correos`; `notificacionId` enlaza con la fila de `notificacion` que se actualiza al enviar. */
export interface TrabajoCorreo {
  notificacionId: string;
  para: string;
  asunto: string;
  cuerpo: string;
  evento: EventoSolicitud['evento'];
}
