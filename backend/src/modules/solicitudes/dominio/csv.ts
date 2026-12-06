/**
 * CSV para Excel en español: separador «;», decimales con coma, UTF-8 con BOM y CRLF.
 * Lo usa la exportación de «Consultar solicitudes».
 */
export const BOM = '﻿';

/** Escapa una celda: comillas dobles si hay «;», comillas, saltos de línea o espacios en los bordes. */
export function celda(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  // Una celda que empiece con = + - @ la tomaría Excel como fórmula: se neutraliza.
  const seguro = /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return /[";\r\n]|^\s|\s$/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function aCsv(filas: (string | number | null | undefined)[][]): string {
  return BOM + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';
}

/** «1500.00» → «1500,00», para que Excel en español lo lea como número. */
export const montoCsv = (monto: string | null | undefined) =>
  monto ? monto.replace('.', ',') : '';

/** Fecha y hora en Caracas, «dd/mm/aaaa hh:mm». */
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
