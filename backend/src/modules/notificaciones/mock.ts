/**
 * Servicio de notificaciones simulado para pruebas: cumple el contrato de CU-04 sin tocar
 * la base de datos. Capa de servicios.
 */
import { EVENTOS_DOMINIO, type EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type { ServicioNotificaciones } from './contrato';

/** Mock de CU-04: registra los eventos recibidos para verificarlos en pruebas. */
export class ServicioNotificacionesMock implements ServicioNotificaciones {
  readonly recibidos: EventoSolicitud[] = [];

  /** Se suscribe a todos los eventos de dominio y guarda cada uno en `recibidos`. */
  registrarSuscriptores(bus: BusDeEventos): void {
    for (const tipo of EVENTOS_DOMINIO) {
      bus.suscribir(tipo, (evento) => {
        this.recibidos.push(evento);
      });
    }
  }
}
