/**
 * Capa de dominio: cálculos puros de dinero, sin acceso a base de datos. Los usa el servicio de
 * solicitudes para fijar el monto aprobable y las rutas para validar el formato del monto.
 */

import type { Monto } from '@alfa/shared';

/**
 * Aritmética de montos exacta al céntimo (RNF-08).
 * Los montos viajan como string ("1500.00") y se operan como céntimos enteros:
 * nunca con números de punto flotante. NUMERIC(14,2) cabe holgado en un entero
 * seguro de JavaScript (hasta 9.007.199.254.740.991 céntimos).
 */
export type Centimos = number;

// Hasta 12 dígitos enteros y, opcionalmente, un punto con 1 o 2 decimales; sin signo ni separadores de miles.
const FORMATO = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/** Valida el formato que acepta la API: hasta 12 enteros y 2 decimales. */
export const esMontoValido = (texto: string): boolean => FORMATO.test(texto);

/** "1500.5" -> 150050. Lanza error si el texto no cumple el formato de monto. */
export function aCentimos(monto: Monto): Centimos {
  const m = FORMATO.exec(monto.trim());
  if (!m) throw new Error(`Monto inválido: "${monto}"`);
  return Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
}

/** 150050 -> "1500.50". Lanza error si no es un entero seguro no negativo. */
export function aMonto(centimos: Centimos): Monto {
  if (!Number.isSafeInteger(centimos) || centimos < 0) {
    throw new Error(`Céntimos inválidos: ${centimos}`);
  }
  const enteros = Math.floor(centimos / 100);
  const decimales = String(centimos % 100).padStart(2, '0');
  return `${enteros}.${decimales}`;
}

/** Resultado de calcularAprobable, todo en céntimos. */
export interface CalculoAprobable {
  disponible: Centimos;
  aprobable: Centimos;
  /** true si lo solicitado supera el disponible (RN-04). */
  ajustado: boolean;
}

/**
 * RN-03: disponible = tope − pagado − comprometido (nunca negativo).
 * RN-04: si lo solicitado supera el disponible, no se rechaza: se ajusta al disponible.
 */
export function calcularAprobable(
  tope: Centimos,
  pagado: Centimos,
  comprometido: Centimos,
  solicitado: Centimos,
): CalculoAprobable {
  // Math.max evita un disponible negativo si lo pagado y comprometido ya superan el tope.
  const disponible = Math.max(0, tope - pagado - comprometido);
  // Se aprueba lo solicitado, pero nunca más que el disponible.
  const aprobable = Math.min(solicitado, disponible);
  return { disponible, aprobable, ajustado: solicitado > disponible };
}
