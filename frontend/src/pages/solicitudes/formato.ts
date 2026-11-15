import {
  ETIQUETA_CAUSAL,
  ETIQUETA_ESTADO,
  type CausalPrestaciones,
  type EstadoSolicitud,
} from '@alfa/shared';

/** "1234567.50" → "1.234.567,50". Sin pasar por número, para no perder céntimos. */
export function formatoMonto(monto: string | null | undefined, moneda = 'Bs.'): string {
  if (monto === null || monto === undefined) return '—';
  const [enteros, decimales = '00'] = monto.split('.');
  return `${moneda} ${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales.padEnd(2, '0')}`;
}

/** Acepta "1.500,50", "1500,5" o "1500.50" y devuelve el formato de la API ("1500.50"). */
export function normalizarMonto(texto: string): string | null {
  const limpio = texto.trim().replace(/\s|Bs\.?/gi, '');
  const conPunto = limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio;
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(conPunto);
  if (!m) return null;
  const normalizado = `${Number(m[1])}.${(m[2] ?? '').padEnd(2, '0')}`;
  return /^0\.00$/.test(normalizado) ? null : normalizado;
}

export const etiquetaEstado = (e: EstadoSolicitud) => ETIQUETA_ESTADO[e] ?? e;

export const etiquetaCausal = (c: string) => ETIQUETA_CAUSAL[c as CausalPrestaciones] ?? c;

export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return fecha.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Horas como las diría una persona: «45 min», «6,5 h», «2,1 días»; «—» si no hay dato. */
export function formatoHoras(horas: number | null | undefined): string {
  if (horas === null || horas === undefined || Number.isNaN(horas)) return '—';
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 48) return `${horas.toLocaleString('es-VE', { maximumFractionDigits: 1 })} h`;
  return `${(horas / 24).toLocaleString('es-VE', { maximumFractionDigits: 1 })} días`;
}

export function hoy(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });
}
