// Formato de fecha y hora para las pantallas de avisos y comunicados.
/**
 * "2 oct 2026, 10:30" en la hora de Venezuela.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32 (ComunicadosRecibidos)
 *   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh)
 */
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
/** "2 oct 2026, 10:30" en la hora de Venezuela. */
export function formatoFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Caracas',
  });
}
