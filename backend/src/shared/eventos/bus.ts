// Capa compartida: bus de eventos entre módulos (publicar/suscribir) sin acoplarlos.
// Diagramas: componentes (33), shared/eventos (src > shared); clases (21), cajas «type»
//   ManejadorDeEvento, «interface» BusDeEventos, «control» BusEnMemoria.
import type { EventoDominio, EventoSolicitud } from '@alfa/shared';

/**
 * Función que reacciona a un evento; puede ser asíncrona.
 *
 * Diagramas: clases (21), caja «type» ManejadorDeEvento, fila «Alias de tipo», columna «Común a
 *   todos los módulos».
 */
export type ManejadorDeEvento = (evento: EventoSolicitud) => Promise<void> | void;

/**
 * Canal de eventos internos entre módulos (sección 13).
 * CU-01 Solicitudes publica; CU-04 Notificaciones se suscribe.
 * Así Solicitudes no necesita saber quién debe enterarse de cada evento.
 *
 * Diagramas: clases (21), caja «interface» BusDeEventos, fila «Contratos», columna «Común a todos
 *   los módulos».
 */
export interface BusDeEventos {
  publicar(evento: EventoSolicitud): Promise<void>;
  suscribir(tipo: EventoDominio, manejador: ManejadorDeEvento): void;
}

/**
 * Implementación en memoria. Los manejadores de CU-04 solo crean el aviso
 * en la bandeja y encolan el correo (pg-boss), por lo que el envío real
 * nunca bloquea la operación que originó el evento (RNF-10).
 *
 * Diagramas: clases (21), caja «control» BusEnMemoria, fila «Implementaciones de los contratos»,
 *   columna «Común a todos los módulos»; componentes (33), shared/eventos (src > shared).
 */
export class BusEnMemoria implements BusDeEventos {
  // Tipo de evento -> lista de manejadores suscritos.
  private readonly manejadores = new Map<EventoDominio, ManejadorDeEvento[]>();

  /**
   * Agrega un manejador a la lista del tipo de evento.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/mock.ts:29 (registrarSuscriptores)
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136 (registrarSuscriptores)
   * Diagramas: clases (21), caja «control» BusEnMemoria, fila «Implementaciones de los contratos»,
   *   columna «Común a todos los módulos»; componentes (33), shared/eventos (src > shared).
   */
  suscribir(tipo: EventoDominio, manejador: ManejadorDeEvento): void {
    const lista = this.manejadores.get(tipo) ?? [];
    lista.push(manejador);
    this.manejadores.set(tipo, lista);
  }

  /**
   * Ejecuta en paralelo todos los manejadores del evento; si uno falla, la publicación falla.
   *
   * Secuencia: [SOL-05.56] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   56 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 45.
   *   Antes:   SOL-05.55 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714 (aplicarEfectos)
   *   Después: SOL-05.57 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136 (registrarSuscriptores)
   *   También es [SOL-06.20] «Descartar o cancelar la solicitud»; [SOL-07.32] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.21] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» BusEnMemoria, fila «Implementaciones de los contratos»,
   *   columna «Común a todos los módulos»; componentes (33), shared/eventos (src > shared).
   */
  async publicar(evento: EventoSolicitud): Promise<void> {
    const lista = this.manejadores.get(evento.evento) ?? [];
    await Promise.all(lista.map((m) => m(evento)));
  }
}
