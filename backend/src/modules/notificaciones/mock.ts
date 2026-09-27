import { EVENTOS_DOMINIO, type EventoSolicitud } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type { ServicioNotificaciones } from './contrato';

/** Mock de CU-04: registra los eventos recibidos para verificarlos en pruebas. */
export class ServicioNotificacionesMock implements ServicioNotificaciones {
  readonly recibidos: EventoSolicitud[] = [];

  registrarSuscriptores(bus: BusDeEventos): void {
    for (const tipo of EVENTOS_DOMINIO) {
      bus.suscribir(tipo, (evento) => {
        this.recibidos.push(evento);
      });
    }
  }
}
