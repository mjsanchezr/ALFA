/**
 * Pruebas del cálculo de saldos: montos en céntimos, meses completos de servicio, días de garantía,
 * tope y disponible, exactos al céntimo.
 *
 * Qué prueba: backend/src/shared/fechas/zona-caracas.ts,
 *   backend/src/modules/empleados/dominio/calculo.ts.
 * Diagramas: componentes (33), empleados/pruebas (src > modules > empleados).
 */
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';
import {
  aCentesimasDePorcentaje,
  aCentimos,
  aMonto,
  calcularDisponible,
  calcularGarantia,
  calcularSaldo,
  calcularTope,
  diasDeGarantia,
  mesesCompletos,
  type EntradaSaldo,
} from '../dominio/calculo';

/** Issue #24 — Garantía (RN-01), tope (RN-02) y disponible (RN-03) exactos al céntimo. */

// Entrada válida de ejemplo; cada caso cambia solo lo que quiere probar.
const entrada = (cambios: Partial<EntradaSaldo>): EntradaSaldo => ({
  salarioIntegral: '400.00',
  fechaIngreso: '2023-01-16',
  hoy: '2026-09-30',
  topePorcentaje: '75.00',
  pagado: '0.00',
  comprometido: '0.00',
  ...cambios,
});

describe('CU-03 montos en céntimos', () => {
  it.each([
    ['0', 0n],
    ['0.5', 50n],
    ['0.05', 5n],
    ['12', 1200n],
    ['1500.00', 150000n],
    ['2853.33', 285333n],
    ['999999999999.99', 99999999999999n],
  ])('aCentimos("%s") = %s', (texto, esperado) => {
    expect(aCentimos(texto)).toBe(esperado);
  });

  it.each(['', '-1', '1,5', '1.234', '.5', '12.', 'abc', '1e3', ' 5', '1000000000000.00'])(
    'rechaza el monto con formato inválido "%s"',
    (texto) => {
      expect(() => aCentimos(texto)).toThrow('Monto inválido');
    },
  );

  it.each([
    [0n, '0.00'],
    [5n, '0.05'],
    [50n, '0.50'],
    [100n, '1.00'],
    [123456n, '1234.56'],
    [99999999999999n, '999999999999.99'],
  ])('aMonto(%s) = "%s" con siempre dos decimales', (centimos, esperado) => {
    expect(aMonto(centimos)).toBe(esperado);
  });

  it('aMonto rechaza céntimos negativos y es el inverso exacto de aCentimos', () => {
    expect(() => aMonto(-1n)).toThrow('negativos');
    for (const monto of ['0.01', '0.99', '10.10', '3333.33', '750.00']) {
      expect(aMonto(aCentimos(monto))).toBe(monto);
    }
  });
});

describe('CU-03 meses completos de servicio', () => {
  it.each([
    ['2023-01-16', '2026-09-30', 44],
    ['2023-01-16', '2026-09-16', 44],
    ['2023-01-16', '2026-09-15', 43],
    ['2024-01-01', '2024-01-01', 0],
    ['2024-01-01', '2024-01-31', 0],
    ['2024-01-01', '2024-02-01', 1],
    ['2025-09-30', '2026-09-30', 12],
    ['2025-09-30', '2026-09-29', 11],
  ])('ingreso %s, hoy %s → %i meses', (ingreso, hoy, meses) => {
    expect(mesesCompletos(ingreso, hoy)).toBe(meses);
  });

  it('el mes sin el día de ingreso cuenta el último día del mes (31-ene, año bisiesto)', () => {
    expect(mesesCompletos('2024-01-31', '2024-02-28')).toBe(0);
    expect(mesesCompletos('2024-01-31', '2024-02-29')).toBe(1);
  });

  it('el mes sin el día de ingreso cuenta el último día del mes (31-ene, año no bisiesto)', () => {
    expect(mesesCompletos('2023-01-31', '2023-02-27')).toBe(0);
    expect(mesesCompletos('2023-01-31', '2023-02-28')).toBe(1);
  });

  it('un mes de 30 días cumple el ingreso del 31 en su último día', () => {
    expect(mesesCompletos('2023-03-31', '2023-04-29')).toBe(0);
    expect(mesesCompletos('2023-03-31', '2023-04-30')).toBe(1);
  });

  it('cruza el cambio de año', () => {
    expect(mesesCompletos('2025-11-20', '2026-02-19')).toBe(2);
    expect(mesesCompletos('2025-11-20', '2026-02-20')).toBe(3);
  });

  it('una fecha de ingreso futura da 0, nunca negativo', () => {
    expect(mesesCompletos('2026-10-01', '2026-09-30')).toBe(0);
    expect(mesesCompletos('2027-01-01', '2026-09-30')).toBe(0);
    expect(mesesCompletos('2026-09-30', '2026-08-30')).toBe(0);
  });

  it.each([
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '2026-02-30',
    '2023-02-29',
    '2100-02-29',
    '2026-4-05',
    '26-04-05',
    '',
    'hoy',
  ])('rechaza la fecha inválida "%s"', (fecha) => {
    expect(() => mesesCompletos(fecha, '2026-09-30')).toThrow('Fecha inválida');
    expect(() => mesesCompletos('2023-01-16', fecha)).toThrow('Fecha inválida');
  });

  it('acepta el 29 de febrero de los años bisiestos (2000 y 2024)', () => {
    expect(mesesCompletos('2000-02-29', '2000-03-29')).toBe(1);
    expect(mesesCompletos('2024-02-29', '2024-03-29')).toBe(1);
  });
});

describe('CU-03 días de garantía (RN-01)', () => {
  it.each([
    [0, 0n],
    [2, 0n],
    [3, 15n],
    [11, 45n],
    [12, 60n], // 4 trimestres; el primer año no suma días adicionales
    [23, 105n],
    [24, 122n], // 8 trimestres + 2 días por el segundo año
    [36, 184n], // 12 trimestres + 4
    [44, 214n], // 14 trimestres + 4 (3 años)
    [72, 370n], // 6 años justos: 24 trimestres + 10
    [180, 928n], // 15 años: 60 trimestres + 28
    [192, 990n], // 16 años: 64 trimestres + 30 (tope)
    [480, 2430n], // 40 años: los adicionales topan en 30
  ])('%i meses → %s días', (meses, dias) => {
    expect(diasDeGarantia(meses)).toBe(dias);
  });
});

describe('CU-03 garantía, tope y disponible', () => {
  it('garantía: un solo redondeo, mitades hacia arriba', () => {
    expect(calcularGarantia(40000n, 214n)).toBe(285333n); // 285333,33
    expect(calcularGarantia(1n, 15n)).toBe(1n); // 0,5 → 1
    expect(calcularGarantia(1n, 14n)).toBe(0n); // 0,466 → 0
    expect(calcularGarantia(3n, 5n)).toBe(1n); // 0,5 → 1
    expect(calcularGarantia(2n, 7n)).toBe(0n); // 0,466 → 0
    expect(calcularGarantia(10001n, 16n)).toBe(5334n); // 5333,87 → 5334
    expect(calcularGarantia(100000n, 0n)).toBe(0n);
  });

  it('tope: porcentaje de la garantía truncado al céntimo, nunca por encima', () => {
    expect(calcularTope(285333n, '75.00')).toBe(213999n); // 213999,75 → 213999
    expect(calcularTope(10n, '75.00')).toBe(7n); // 7,5 → 7
    expect(calcularTope(2n, '75.00')).toBe(1n); // 1,5 → 1
    expect(calcularTope(1n, '75.00')).toBe(0n);
    expect(calcularTope(100000n, '75.00')).toBe(75000n);
    expect(calcularTope(100000n, null)).toBe(75000n); // sin porcentaje: 75%
    expect(calcularTope(100000n, '50')).toBe(50000n);
    expect(calcularTope(333n, '33.33')).toBe(110n); // 110,98 → 110
    expect(calcularTope(12345n, '100.00')).toBe(12345n);
  });

  it.each([
    ['75.00', 7500n],
    ['75', 7500n],
    ['62.5', 6250n],
    ['0.01', 1n],
    ['100', 10000n],
  ])('porcentaje "%s" = %s centésimas', (texto, centesimas) => {
    expect(aCentesimasDePorcentaje(texto)).toBe(centesimas);
  });

  it('un porcentaje nulo usa el 75% y uno inválido o fuera de rango se rechaza', () => {
    expect(aCentesimasDePorcentaje(null)).toBe(7500n);
    expect(() => aCentesimasDePorcentaje('abc')).toThrow('Porcentaje inválido');
    expect(() => aCentesimasDePorcentaje('75.123')).toThrow('Porcentaje inválido');
    expect(() => aCentesimasDePorcentaje('0')).toThrow('fuera de rango');
    expect(() => aCentesimasDePorcentaje('100.01')).toThrow('fuera de rango');
    expect(() => aCentesimasDePorcentaje('101')).toThrow('fuera de rango');
  });

  it('disponible = tope − pagado − comprometido, nunca negativo', () => {
    expect(calcularDisponible(75000n, 0n, 0n)).toBe(75000n);
    expect(calcularDisponible(75000n, 30000n, 0n)).toBe(45000n);
    expect(calcularDisponible(75000n, 0n, 40000n)).toBe(35000n);
    expect(calcularDisponible(75000n, 75000n, 0n)).toBe(0n);
    expect(calcularDisponible(75000n, 50000n, 50000n)).toBe(0n);
    expect(calcularDisponible(0n, 0n, 0n)).toBe(0n);
  });
});

describe('CU-03 calcularSaldo: vectores del paquete', () => {
  it('salario 400,00, ingreso 2023-01-16, hoy 2026-09-30 → garantía 2853,33 y tope 2139,99', () => {
    const r = calcularSaldo(entrada({}));
    expect(r.mesesCompletos).toBe(44);
    expect(r.diasDeGarantia).toBe(214n);
    expect(r).toMatchObject({
      garantiaAcumulada: '2853.33',
      tope: '2139.99',
      montoAnticipado: '0.00',
      montoComprometido: '0.00',
      montoDisponible: '2139.99',
    });
  });

  it('salario 3000,00 con 12 meses exactos (ejemplo de la revisión de #31) → 6000,00 y 4500,00', () => {
    const r = calcularSaldo(
      entrada({ salarioIntegral: '3000.00', fechaIngreso: '2025-09-30', hoy: '2026-09-30' }),
    );
    expect(r.mesesCompletos).toBe(12);
    expect(r.garantiaAcumulada).toBe('6000.00');
    expect(r.tope).toBe('4500.00');
    expect(r.montoDisponible).toBe('4500.00');
  });

  it('ingreso hace menos de tres meses → garantía, tope y disponible en cero', () => {
    const r = calcularSaldo(entrada({ fechaIngreso: '2026-07-31', hoy: '2026-09-30' }));
    expect(r.mesesCompletos).toBe(2);
    expect(r).toMatchObject({
      garantiaAcumulada: '0.00',
      tope: '0.00',
      montoDisponible: '0.00',
    });
  });

  it('fecha de ingreso futura → todo en cero', () => {
    const r = calcularSaldo(entrada({ fechaIngreso: '2027-01-01' }));
    expect(r).toMatchObject({ mesesCompletos: 0, garantiaAcumulada: '0.00', tope: '0.00' });
  });

  it('24 meses exactos suman 2 días adicionales y 12 meses exactos ninguno', () => {
    const veinticuatro = calcularSaldo(entrada({ fechaIngreso: '2024-09-30' }));
    expect(veinticuatro.mesesCompletos).toBe(24);
    expect(veinticuatro.diasDeGarantia).toBe(122n);
    const doce = calcularSaldo(entrada({ fechaIngreso: '2025-09-30' }));
    expect(doce.mesesCompletos).toBe(12);
    expect(doce.diasDeGarantia).toBe(60n);
  });

  it('6 años justos → 24 trimestres y 10 días adicionales = 370 días', () => {
    const r = calcularSaldo(
      entrada({ salarioIntegral: '300.00', fechaIngreso: '2020-09-30', hoy: '2026-09-30' }),
    );
    expect(r.mesesCompletos).toBe(72);
    expect(r.diasDeGarantia).toBe(370n);
    expect(r.garantiaAcumulada).toBe('3700.00');
    expect(r.tope).toBe('2775.00');
  });

  it('40 años de servicio: los días adicionales topan en 30', () => {
    const r = calcularSaldo(entrada({ fechaIngreso: '1986-09-30', hoy: '2026-09-30' }));
    expect(r.mesesCompletos).toBe(480);
    expect(r.diasDeGarantia).toBe(2430n);
  });

  it('ingreso 31-ene-2024: 0 meses el 28-feb y 1 mes el 29-feb (año bisiesto)', () => {
    const base = { fechaIngreso: '2024-01-31' };
    expect(calcularSaldo(entrada({ ...base, hoy: '2024-02-28' })).mesesCompletos).toBe(0);
    expect(calcularSaldo(entrada({ ...base, hoy: '2024-02-29' })).mesesCompletos).toBe(1);
  });

  it('ingreso 31-ene-2023: el 28-feb ya es 1 mes cumplido', () => {
    expect(
      calcularSaldo(entrada({ fechaIngreso: '2023-01-31', hoy: '2023-02-28' })).mesesCompletos,
    ).toBe(1);
  });
});

describe('CU-03 calcularSaldo: casos de la sección 9.1', () => {
  // Garantía de 1000,00: salario 500,00 con 12 meses exactos (4 trimestres = 60 días):
  // 500,00 × 60 / 30 = 1000,00.
  const garantia1000 = { salarioIntegral: '500.00', fechaIngreso: '2025-09-30' };

  it('garantía 1000,00 → tope 750,00', () => {
    const r = calcularSaldo(entrada(garantia1000));
    expect(r.garantiaAcumulada).toBe('1000.00');
    expect(r.tope).toBe('750.00');
    expect(r.montoDisponible).toBe('750.00');
  });

  it('pagado 300,00 → disponible 450,00', () => {
    const r = calcularSaldo(entrada({ ...garantia1000, pagado: '300.00' }));
    expect(r.montoAnticipado).toBe('300.00');
    expect(r.montoDisponible).toBe('450.00');
  });

  it('otra solicitud abierta por 400,00 → disponible 350,00', () => {
    const r = calcularSaldo(entrada({ ...garantia1000, comprometido: '400.00' }));
    expect(r.montoComprometido).toBe('400.00');
    expect(r.montoDisponible).toBe('350.00');
  });

  it('tope ya consumido → disponible 0,00', () => {
    expect(calcularSaldo(entrada({ ...garantia1000, pagado: '750.00' })).montoDisponible).toBe(
      '0.00',
    );
    expect(
      calcularSaldo(entrada({ ...garantia1000, pagado: '300.00', comprometido: '450.00' }))
        .montoDisponible,
    ).toBe('0.00');
  });

  it('si lo pagado y lo comprometido superan el tope, el disponible no es negativo', () => {
    const r = calcularSaldo(entrada({ ...garantia1000, pagado: '700.00', comprometido: '200.00' }));
    expect(r.montoDisponible).toBe('0.00');
  });

  it('usa el porcentaje del tipo de anticipo y el 75% si no tiene', () => {
    expect(calcularSaldo(entrada({ ...garantia1000, topePorcentaje: '50.00' })).tope).toBe(
      '500.00',
    );
    expect(calcularSaldo(entrada({ ...garantia1000, topePorcentaje: null })).tope).toBe('750.00');
  });

  it('un salario con centavos sueltos redondea una sola vez, al final', () => {
    // 1234,57 × 60 días / 30 = 2469,14 exacto; el 75% (1851,855) se trunca a 1851,85
    const r = calcularSaldo(entrada({ salarioIntegral: '1234.57', fechaIngreso: '2025-09-30' }));
    expect(r.garantiaAcumulada).toBe('2469.14');
    expect(r.tope).toBe('1851.85');
  });

  it('rechaza montos y fechas inválidos', () => {
    expect(() => calcularSaldo(entrada({ salarioIntegral: '400,00' }))).toThrow('Monto inválido');
    expect(() => calcularSaldo(entrada({ pagado: '-1' }))).toThrow('Monto inválido');
    expect(() => calcularSaldo(entrada({ comprometido: 'x' }))).toThrow('Monto inválido');
    expect(() => calcularSaldo(entrada({ hoy: '30/09/2026' }))).toThrow('Fecha inválida');
  });
});

describe('CU-03 fecha de hoy en America/Caracas', () => {
  it('usa la zona de Caracas (UTC−4), no la del servidor', () => {
    // 02:00 UTC del 1 de octubre sigue siendo el 30 de septiembre a las 22:00 en Caracas.
    expect(hoyEnCaracas(new Date('2026-10-01T02:00:00Z'))).toBe('2026-09-30');
    expect(hoyEnCaracas(new Date('2026-10-01T04:00:00Z'))).toBe('2026-10-01');
  });

  it('sin argumentos devuelve una fecha con formato AAAA-MM-DD', () => {
    expect(hoyEnCaracas()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
