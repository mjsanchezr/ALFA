/**
 * Pruebas unitarias de dominio/montos.ts: conversión texto <-> céntimos, validación de formato y
 * cálculo del monto aprobable (RN-03 y RN-04). No usan base de datos.
 *
 * Qué prueba: backend/src/modules/solicitudes/dominio/montos.ts.
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */

import { aCentimos, aMonto, calcularAprobable, esMontoValido } from '../dominio/montos';

describe('CU-01 montos exactos al céntimo (RNF-08)', () => {
  it.each([
    ['0.01', 1],
    ['1', 100],
    ['1.5', 150],
    ['750.00', 75000],
    ['999999999999.99', 99999999999999],
  ])('%s → %i céntimos', (monto, centimos) => {
    expect(aCentimos(monto)).toBe(centimos);
  });

  it('ida y vuelta sin perder céntimos', () => {
    for (const m of ['0.00', '0.10', '12.34', '1000.00', '450.99']) {
      expect(aMonto(aCentimos(m))).toBe(m);
    }
  });

  it('suma sin errores de punto flotante (0,10 + 0,20 = 0,30)', () => {
    expect(aMonto(aCentimos('0.10') + aCentimos('0.20'))).toBe('0.30');
  });

  it.each(['', 'abc', '-5.00', '1.234', '1,50', '1e3', '1234567890123.00'])('rechaza "%s"', (m) => {
    expect(esMontoValido(m)).toBe(false);
    expect(() => aCentimos(m)).toThrow();
  });

  it('no formatea céntimos negativos ni no enteros', () => {
    expect(() => aMonto(-1)).toThrow();
    expect(() => aMonto(1.5)).toThrow();
  });
});

describe('CU-01 monto aprobable: casos de la sección 15.1', () => {
  const tope = aCentimos('750.00'); // garantía 1.000,00 → tope 75%

  it.each([
    ['monto dentro del tope', '0.00', '0.00', '500.00', '500.00', false],
    ['monto igual al tope', '0.00', '0.00', '750.00', '750.00', false],
    ['monto sobre el tope (se ajusta, RN-04)', '0.00', '0.00', '900.00', '750.00', true],
    ['anticipo previo pagado', '300.00', '0.00', '600.00', '450.00', true],
    ['solicitud abierta simultánea', '0.00', '400.00', '400.00', '350.00', true],
  ])('%s', (_caso, pagado, comprometido, solicitado, aprobable, ajustado) => {
    const r = calcularAprobable(
      tope,
      aCentimos(pagado),
      aCentimos(comprometido),
      aCentimos(solicitado),
    );
    expect(aMonto(r.aprobable)).toBe(aprobable);
    expect(r.ajustado).toBe(ajustado);
  });

  it('saldo cero: disponible 0 (RN-05)', () => {
    expect(calcularAprobable(tope, tope, 0, 100).disponible).toBe(0);
  });

  it('el disponible nunca es negativo', () => {
    const r = calcularAprobable(tope, tope, aCentimos('100.00'), 100);
    expect(r.disponible).toBe(0);
    expect(r.aprobable).toBe(0);
  });
});
