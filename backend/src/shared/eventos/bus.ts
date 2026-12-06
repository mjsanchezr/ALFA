// Capa compartida: bus de eventos entre módulos (publicar/suscribir) sin acoplarlos.
import type { EventoDominio, EventoSolicitud } from '@alfa/shared';

/** Función que reacciona a un evento; puede ser asíncrona. */
export type ManejadorDeEvento = (evento: EventoSolicitud) => Promise<void> | void;

/**
 * Canal de eventos internos entre módulos (sección 13).
 * CU-01 Solicitudes publica; CU-04 Notificaciones se suscribe.
 * Así Solicitudes no necesita saber quién debe enterarse de cada evento.
 */
export interface BusDeEventos {
  publicar(evento: EventoSolicitud): Promise<void>;
  suscribir(tipo: EventoDominio, manejador: ManejadorDeEvento): void;
}

/**
 * Implementación en memoria. Los manejadores de CU-04 solo crean el aviso
 * en la bandeja y encolan el correo (pg-boss), por lo que el envío real
 * nunca bloquea la operación que originó el evento (RNF-10).
 */
export class BusEnMemoria implements BusDeEventos {
  // Tipo de evento -> lista de manejadores suscritos.
  private readonly manejadores = new Map<EventoDominio, ManejadorDeEvento[]>();

  /** Agrega un manejador a la lista del tipo de evento. */
  suscribir(tipo: EventoDominio, manejador: ManejadorDeEvento): void {
    const lista = this.manejadores.get(tipo) ?? [];
    lista.push(manejador);
    this.manejadores.set(tipo, lista);
  }

  /** Ejecuta en paralelo todos los manejadores del evento; si uno falla, la publicación falla. */
  async publicar(evento: EventoSolicitud): Promise<void> {
    const lista = this.manejadores.get(evento.evento) ?? [];
    await Promise.all(lista.map((m) => m(evento)));
  }
}
