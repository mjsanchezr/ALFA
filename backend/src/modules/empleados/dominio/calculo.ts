/**
 * Cálculo de la garantía de prestaciones, del tope y del saldo disponible
 * (RN-01, RN-02 y RN-03; UC-03.3).
 *
 * Todo se opera en céntimos enteros con `BigInt` (RNF-08): no hay `number` ni
 * `parseFloat` en ninguna cuenta con dinero, así que los resultados son exactos.
 *
 * Suposición legal (issue #7): los días de garantía siguen el Art. 142 LOTTT tal como
 * lo resume RN-01: 15 días de salario por trimestre completo de servicio, más 2 días
 * adicionales por cada año de servicio a partir del primero, acumulativos hasta un máximo
 * de 30 días adicionales. Las tres constantes de abajo son el único lugar donde viven esos
 * números; si la verificación contra el texto oficial cambia alguno, se corrige aquí.
 * El salario integral se toma como mensual y el salario diario es `salario / 30`.
 */

/** Días de salario que se acumulan por cada trimestre completo de servicio (RN-01). */
export const DIAS_POR_TRIMESTRE = 15n;
/** Días adicionales por cada año de servicio a partir del primero (RN-01, Art. 142 LOTTT). */
export const DIAS_ADICIONALES_POR_ANIO = 2n;
/** Tope de los días adicionales acumulados (RN-01, Art. 142 LOTTT). */
export const TOPE_DIAS_ADICIONALES = 30n;
/** Un mes comercial de 30 días: el salario diario es el mensual entre este número. */
export const DIAS_DEL_MES = 30n;
/** Porcentaje del tope cuando el tipo de anticipo no define uno (RN-02, Art. 144 LOTTT). */
export const PORCENTAJE_TOPE_POR_DEFECTO = '75.00';

const MESES_POR_TRIMESTRE = 3;
const MESES_POR_ANIO = 12;
const FORMATO_MONTO = /^(\d{1,12})(?:\.(\d{1,2}))?$/;
const FORMATO_PORCENTAJE = /^(\d{1,3})(?:\.(\d{1,2}))?$/;
const FORMATO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Convierte un monto `"1500.5"` o `"1500.50"` en céntimos enteros. */
export function aCentimos(monto: string): bigint {
  const m = FORMATO_MONTO.exec(monto);
  if (!m) throw new Error(`Monto inválido: "${monto}"`);
  return BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
}

/** Convierte céntimos enteros en un monto con siempre dos decimales (`"1500.50"`). */
export function aMonto(centimos: bigint): string {
  if (centimos < 0n) throw new Error(`Los céntimos no pueden ser negativos: ${centimos}`);
  const enteros = centimos / 100n;
  const decimales = (centimos % 100n).toString().padStart(2, '0');
  return `${enteros}.${decimales}`;
}

interface FechaCivil {
  anio: number;
  mes: number;
  dia: number;
}

const DIAS_POR_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const esBisiesto = (anio: number) => (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
const diasDelMes = (anio: number, mes: number) =>
  mes === 2 && esBisiesto(anio) ? 29 : DIAS_POR_MES[mes - 1];

function leerFecha(texto: string): FechaCivil {
  const m = FORMATO_FECHA.exec(texto);
  const fecha = m && { anio: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
  if (!fecha || fecha.mes < 1 || fecha.mes > 12 || fecha.dia < 1) {
    throw new Error(`Fecha inválida: "${texto}" (se espera AAAA-MM-DD)`);
  }
  if (fecha.dia > diasDelMes(fecha.anio, fecha.mes)) {
    throw new Error(`Fecha inválida: "${texto}" (el día no existe en ese mes)`);
  }
  return fecha;
}

/**
 * Meses completos de servicio entre `fechaIngreso` y `hoy` (ambas `AAAA-MM-DD`).
 * Un mes se cumple cuando `hoy` alcanza el día de ingreso de ese mes; si el mes no tiene
 * ese día, cuenta el último día del mes (ingreso 31-ene → el 28-feb ya es 1 mes).
 * Si el ingreso es posterior a `hoy`, son 0.
 */
export function mesesCompletos(fechaIngreso: string, hoy: string): number {
  const ingreso = leerFecha(fechaIngreso);
  const actual = leerFecha(hoy);
  const meses = (actual.anio - ingreso.anio) * MESES_POR_ANIO + (actual.mes - ingreso.mes);
  const diaDeCumplimiento = Math.min(ingreso.dia, diasDelMes(actual.anio, actual.mes));
  const completos = actual.dia >= diaDeCumplimiento ? meses : meses - 1;
  return Math.max(0, completos);
}

/** Días de salario acumulados como garantía para esos meses de servicio (RN-01). */
export function diasDeGarantia(meses: number): bigint {
  const trimestres = BigInt(Math.floor(meses / MESES_POR_TRIMESTRE));
  const anios = BigInt(Math.floor(meses / MESES_POR_ANIO));
  const aniosAdicionales = anios > 1n ? anios - 1n : 0n;
  const adicionales = DIAS_ADICIONALES_POR_ANIO * aniosAdicionales;
  return (
    DIAS_POR_TRIMESTRE * trimestres +
    (adicionales < TOPE_DIAS_ADICIONALES ? adicionales : TOPE_DIAS_ADICIONALES)
  );
}

/**
 * Garantía acumulada en céntimos: `salario × días / 30`, redondeada al céntimo más
 * cercano (mitades hacia arriba) con un solo redondeo al final.
 */
export function calcularGarantia(salarioIntegral: bigint, dias: bigint): bigint {
  return (salarioIntegral * dias + DIAS_DEL_MES / 2n) / DIAS_DEL_MES;
}

/** Porcentaje `"75.00"` expresado en centésimas de punto (7500). `null` usa el 75% (RN-02). */
export function aCentesimasDePorcentaje(porcentaje: string | null): bigint {
  const m = FORMATO_PORCENTAJE.exec(porcentaje ?? PORCENTAJE_TOPE_POR_DEFECTO);
  if (!m) throw new Error(`Porcentaje inválido: "${porcentaje}"`);
  const centesimas = BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
  if (centesimas === 0n || centesimas > 10000n) {
    throw new Error(`Porcentaje fuera de rango: "${porcentaje}"`);
  }
  return centesimas;
}

/** Tope del anticipo: el porcentaje de la garantía, truncado al céntimo (nunca lo supera). */
export function calcularTope(garantia: bigint, porcentaje: string | null): bigint {
  return (garantia * aCentesimasDePorcentaje(porcentaje)) / 10000n;
}

/** Disponible = tope − pagado − comprometido, nunca negativo (RN-03). */
export function calcularDisponible(tope: bigint, pagado: bigint, comprometido: bigint): bigint {
  const disponible = tope - pagado - comprometido;
  return disponible > 0n ? disponible : 0n;
}

export interface EntradaSaldo {
  /** Salario integral mensual, p. ej. `"400.00"`. */
  salarioIntegral: string;
  /** `AAAA-MM-DD`. */
  fechaIngreso: string;
  /** Fecha de cálculo `AAAA-MM-DD` (se inyecta para poder probar). */
  hoy: string;
  /** `tipo.topePorcentaje`, p. ej. `"75.00"`; `null` usa 75. */
  topePorcentaje: string | null;
  pagado: string;
  comprometido: string;
}

export interface ResultadoSaldo {
  mesesCompletos: number;
  diasDeGarantia: bigint;
  garantiaAcumulada: string;
  tope: string;
  montoAnticipado: string;
  montoComprometido: string;
  montoDisponible: string;
}

/** Calcula garantía, tope y disponible de un empleado (UC-03.3). Montos en `string`. */
export function calcularSaldo(entrada: EntradaSaldo): ResultadoSaldo {
  const meses = mesesCompletos(entrada.fechaIngreso, entrada.hoy);
  const dias = diasDeGarantia(meses);
  const garantia = calcularGarantia(aCentimos(entrada.salarioIntegral), dias);
  const tope = calcularTope(garantia, entrada.topePorcentaje);
  const pagado = aCentimos(entrada.pagado);
  const comprometido = aCentimos(entrada.comprometido);
  return {
    mesesCompletos: meses,
    diasDeGarantia: dias,
    garantiaAcumulada: aMonto(garantia),
    tope: aMonto(tope),
    montoAnticipado: aMonto(pagado),
    montoComprometido: aMonto(comprometido),
    montoDisponible: aMonto(calcularDisponible(tope, pagado, comprometido)),
  };
}

/**
 * Fecha de hoy (`AAAA-MM-DD`) en America/Caracas: la empresa y sus empleados viven en
 * esa zona, no en la del servidor. El reloj se inyecta para poder probarla.
 */
export function hoyEnCaracas(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });
}
