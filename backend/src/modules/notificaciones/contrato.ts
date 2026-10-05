import type { EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';

/**
 * Contrato de CU-04 Notificaciones + reportes.
 * Responsable: José Berroterán.
 * CU-04 no expone métodos a CU-01: se suscribe a sus eventos en el bus.
 */
export interface ServicioNotificaciones {
  /** Registra los manejadores de los eventos de dominio en el bus. */
  registrarSuscriptores(bus: BusDeEventos): void;
}

/** Nombre de la cola de pg-boss donde se encolan los correos (RF-NOT-06). */
export const COLA_CORREOS = 'correos';

export interface TrabajoCorreo {
  notificacionId: string;
  para: string;
  asunto: string;
  cuerpo: string;
  evento: EventoSolicitud['evento'];
}

export interface MetricaEstado {
  estado: string;
  cantidad: number;
  montoTotal: number;
}

export interface MetricaTipo {
  tipo: string;
  cantidad: number;
  montoTotal: number;
}

export interface RespuestaDashboard {
  porEstado: MetricaEstado[];
  porTipo: MetricaTipo[];
}
