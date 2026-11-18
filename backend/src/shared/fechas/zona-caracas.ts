// Capa compartida: manejo de fechas en la zona horaria de las empresas (Venezuela).
/** Zona horaria de las empresas de ALFA: Venezuela. */
export const ZONA_CARACAS = 'America/Caracas';

/**
 * Fecha de hoy (`AAAA-MM-DD`) en America/Caracas: la empresa y sus empleados viven en
 * esa zona, no en la del servidor. El reloj se inyecta para poder probarla.
 */
export function hoyEnCaracas(ahora: Date = new Date()): string {
  // El idioma "en-CA" se usa solo porque produce el formato AAAA-MM-DD.
  return ahora.toLocaleDateString('en-CA', { timeZone: ZONA_CARACAS });
}
