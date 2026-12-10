/**
 * CSV para Excel en español: separador «;», decimales con coma, UTF-8 con BOM y CRLF.
 * Lo usa la exportación de «Consultar solicitudes».
 *
 * Diagramas: componentes (33), solicitudes/dominio (src > modules > solicitudes); clases (21), sin
 *   caja: el archivo es del segundo Sprint y el diagrama publicado es anterior.
 */
export const BOM = '﻿';

/**
 * Escapa una celda: comillas dobles si hay «;», comillas, saltos de línea o espacios en los bordes.
 *
 * Secuencia: [SOL-14.22] recorrido «Exportar la consulta a Excel» (GET /api/solicitudes/exportar),
 *   paso 22 de 26.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-14.21 backend/src/modules/solicitudes/dominio/csv.ts:40 (aCsv)
 *   Después: SOL-14.23 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244 (registrarAuditoria)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function celda(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  // Una celda que empiece con = + - @ la tomaría Excel como fórmula: se neutraliza.
  const seguro = /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return /[";\r\n]|^\s|\s$/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

/**
 * Arma el texto del CSV para Excel: empieza con la marca BOM, escapa cada celda, las separa con «;»
 * y termina cada fila con CRLF.
 *
 * Secuencia: [SOL-14.21] recorrido «Exportar la consulta a Excel» (GET /api/solicitudes/exportar),
 *   paso 21 de 26.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-14.20 backend/src/modules/solicitudes/dominio/csv.ts:55 (montoCsv)
 *   Después: SOL-14.22 backend/src/modules/solicitudes/dominio/csv.ts:21 (celda)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function aCsv(filas: (string | number | null | undefined)[][]): string {
  return BOM + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';
}

/**
 * «1500.00» → «1500,00», para que Excel en español lo lea como número.
 *
 * Secuencia: [SOL-14.20] recorrido «Exportar la consulta a Excel» (GET /api/solicitudes/exportar),
 *   paso 20 de 26.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-14.19 backend/src/modules/solicitudes/dominio/csv.ts:69 (fechaCsv)
 *   Después: SOL-14.21 backend/src/modules/solicitudes/dominio/csv.ts:40 (aCsv)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export const montoCsv = (monto: string | null | undefined) =>
  monto ? monto.replace('.', ',') : '';

/**
 * Fecha y hora en Caracas, «dd/mm/aaaa hh:mm».
 *
 * Secuencia: [SOL-14.19] recorrido «Exportar la consulta a Excel» (GET /api/solicitudes/exportar),
 *   paso 19 de 26.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-14.18 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Después: SOL-14.20 backend/src/modules/solicitudes/dominio/csv.ts:55 (montoCsv)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function fechaCsv(fecha: Date | string | null | undefined): string {
  if (!fecha) return '';
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleString('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace(',', '');
}
