/**
 * Pruebas del CSV para Excel: escapa separadores, comillas y saltos de línea, neutraliza las
 * fórmulas, arma el archivo con BOM, «;» y CRLF, y escribe montos con coma y fechas en hora de
 * Caracas.
 *
 * Qué prueba: backend/src/modules/solicitudes/dominio/csv.ts.
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */
import { aCsv, celda, fechaCsv, montoCsv } from '../dominio/csv';

describe('CSV para Excel (Consultar solicitudes)', () => {
  it('escapa separadores, comillas y saltos de línea', () => {
    expect(celda('Ana Pérez')).toBe('Ana Pérez');
    expect(celda('Ventas; Caracas')).toBe('"Ventas; Caracas"');
    expect(celda('Dijo "no"')).toBe('"Dijo ""no"""');
    expect(celda('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"');
    expect(celda(null)).toBe('');
  });

  it('neutraliza las celdas que Excel tomaría como fórmulas', () => {
    expect(celda('=SUMA(A1:A9)')).toBe("'=SUMA(A1:A9)");
    expect(celda('-1')).toBe("'-1");
  });

  it('arma el archivo con BOM, «;» y CRLF, y los montos con coma', () => {
    const csv = aCsv([
      ['Empleado', 'Monto'],
      ['Ana', montoCsv('1500.00')],
    ]);
    expect(csv).toBe('﻿Empleado;Monto\r\nAna;1500,00\r\n');
    expect(montoCsv(null)).toBe('');
  });

  it('escribe las fechas en la hora de Caracas', () => {
    expect(fechaCsv('2026-10-02T14:30:00.000Z')).toBe('02/10/2026 10:30');
    expect(fechaCsv(null)).toBe('');
    expect(fechaCsv('no es fecha')).toBe('');
  });
});
