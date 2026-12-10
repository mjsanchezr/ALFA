/**
 * Funciones de formato y conversión compartidas por solicitudes y empleados: montos en bolívares,
 * fechas, tamaños de archivo y etiquetas legibles de estados y causales.
 *
 * Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
 *   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
 */
import {
  ETIQUETA_CAUSAL,
  ETIQUETA_ESTADO,
  type CausalPrestaciones,
  type EstadoSolicitud,
} from '@alfa/shared';

/**
 * "1234567.50" → "1.234.567,50". Sin pasar por número, para no perder céntimos.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador) y 9 más
 */
export function formatoMonto(monto: string | null | undefined, moneda = 'Bs.'): string {
  if (monto === null || monto === undefined) return '—';
  const [enteros, decimales = '00'] = monto.split('.');
  return `${moneda} ${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales.padEnd(2, '0')}`;
}

/**
 * Acepta "1.500,50", "1500,5" o "1500.50" y devuelve el formato de la API ("1500.50").
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:636 (guardar)
 *   Antes:   frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:92 (guardar)
 *   Antes:   frontend/src/modules/empleados/validacion.ts:91 (validarEmpleado)
 */
export function normalizarMonto(texto: string): string | null {
  const limpio = texto.trim().replace(/\s|Bs\.?/gi, '');
  const conPunto = limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio;
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(conPunto);
  if (!m) return null;
  const normalizado = `${Number(m[1])}.${(m[2] ?? '').padEnd(2, '0')}`;
  return /^0\.00$/.test(normalizado) ? null : normalizado;
}

/**
 * Nombre legible del estado (BORRADOR → "Borrador"); si no se conoce, muestra el código tal cual.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/ListaSolicitudes.tsx:20 (EstadoSolicitud)
 */
export const etiquetaEstado = (e: EstadoSolicitud) => ETIQUETA_ESTADO[e] ?? e;

/**
 * Nombre legible de la causal de la solicitud; si no se conoce, muestra el código.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador)
 *   Antes:   frontend/src/modules/solicitudes/paginas/ListaSolicitudes.tsx:33 (ListaSolicitudes) y 1 más
 */
export const etiquetaCausal = (c: string) => ETIQUETA_CAUSAL[c as CausalPrestaciones] ?? c;

/**
 * Fecha corta en español de Venezuela. Las fechas sin hora se fijan a mediodía para que la zona horaria no las corra un día.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:355 (Recorrido)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895 (InstruccionPago) y 5 más
 */
export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return fecha.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Tamaño de archivo legible: bytes, KB o MB.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446 (Soportes)
 */
export function formatoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Horas como las diría una persona: «45 min», «6,5 h», «2,1 días»; «—» si no hay dato.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:355 (Recorrido)
 */
export function formatoHoras(horas: number | null | undefined): string {
  if (horas === null || horas === undefined || Number.isNaN(horas)) return '—';
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 48) return `${horas.toLocaleString('es-VE', { maximumFractionDigits: 1 })} h`;
  return `${(horas / 24).toLocaleString('es-VE', { maximumFractionDigits: 1 })} días`;
}

/**
 * Fecha de hoy (`AAAA-MM-DD`) en la hora de Caracas, no la del navegador. El formato `en-CA` da justo ese orden.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895 (InstruccionPago)
 *   Antes:   frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:180 (FormularioEmpleado)
 *   Antes:   frontend/src/modules/empleados/validacion.ts:91 (validarEmpleado)
 */
export function hoy(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });
}
