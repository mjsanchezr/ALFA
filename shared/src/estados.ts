/**
 * Estados de la solicitud de anticipo y sus transiciones (máquina de estados).
 * Capa de dominio puro, sin acceso a datos. Lo usan el backend (módulo Solicitudes, para
 * validar cada cambio de estado) y el frontend (etiquetas y filtros).
 * Flujo: BORRADOR, ENVIADA, EN_REVISION, APROBADA o RECHAZADA, PAGO_INSTRUIDO, PAGADA (y CANCELADA).
 */
import type { Rol } from './dominio';
import type { EventoDominio } from './eventos';

/**
 * Máquina de estados de SolicitudDeAnticipo (sección 12.2).
 * Tabla congelada en el Sprint 0. La implementación que la aplica
 * pertenece al módulo CU-01 Solicitudes.
 */
export const ESTADOS_SOLICITUD = [
  'BORRADOR',
  'ENVIADA',
  'EN_REVISION',
  'APROBADA',
  'RECHAZADA',
  'CANCELADA',
  'PAGO_INSTRUIDO',
  'PAGADA',
] as const;
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];

/** Texto visible de cada estado. */
export const ETIQUETA_ESTADO: Record<EstadoSolicitud, string> = {
  BORRADOR: 'Borrador',
  ENVIADA: 'Enviada',
  EN_REVISION: 'En revisión',
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  CANCELADA: 'Cancelada',
  PAGO_INSTRUIDO: 'Pago instruido',
  PAGADA: 'Pagada',
};

/** Estados que comprometen monto del saldo disponible (RN-03). */
export const ESTADOS_QUE_COMPROMETEN: readonly EstadoSolicitud[] = [
  'EN_REVISION',
  'APROBADA',
  'PAGO_INSTRUIDO',
];

/** Estados finales: no admiten más transiciones. */
export const ESTADOS_FINALES: readonly EstadoSolicitud[] = ['RECHAZADA', 'CANCELADA', 'PAGADA'];

/** Acciones que mueven una solicitud de un estado a otro. */
export type AccionSolicitud =
  | 'ENVIAR'
  | 'CANCELAR'
  | 'VALIDACION_CORRECTA'
  | 'VALIDACION_FALLIDA'
  | 'APROBAR'
  | 'RECHAZAR'
  | 'EMITIR_INSTRUCCION'
  | 'CONFIRMAR_PAGO';

/** Quién puede ejecutar una acción: un rol, o el propio SISTEMA (pasos automáticos). */
export type Ejecutor = Rol | 'SISTEMA';

/** Una regla de la máquina de estados: desde `origen`, con `accion`, se llega a `destino`. */
export interface Transicion {
  origen: EstadoSolicitud;
  accion: AccionSolicitud;
  destino: EstadoSolicitud;
  ejecutor: Ejecutor;
  /** Evento que se publica para CU-04 al completar la transición, si aplica. */
  evento: EventoDominio | null;
}

/** Todas las transiciones permitidas; cualquier otra combinación estado/acción es inválida. */
export const TRANSICIONES: readonly Transicion[] = [
  { origen: 'BORRADOR', accion: 'ENVIAR', destino: 'ENVIADA', ejecutor: 'EMPLEADO', evento: null },
  {
    origen: 'BORRADOR',
    accion: 'CANCELAR',
    destino: 'CANCELADA',
    ejecutor: 'EMPLEADO',
    evento: null,
  },
  {
    origen: 'ENVIADA',
    accion: 'VALIDACION_CORRECTA',
    destino: 'EN_REVISION',
    ejecutor: 'SISTEMA',
    evento: 'solicitud_en_revision',
  },
  {
    origen: 'ENVIADA',
    accion: 'VALIDACION_FALLIDA',
    destino: 'RECHAZADA',
    ejecutor: 'SISTEMA',
    evento: 'solicitud_rechazada',
  },
  {
    origen: 'EN_REVISION',
    accion: 'APROBAR',
    destino: 'APROBADA',
    ejecutor: 'ADMIN_RRHH',
    evento: null,
  },
  {
    origen: 'EN_REVISION',
    accion: 'RECHAZAR',
    destino: 'RECHAZADA',
    ejecutor: 'ADMIN_RRHH',
    evento: 'solicitud_rechazada',
  },
  {
    origen: 'EN_REVISION',
    accion: 'CANCELAR',
    destino: 'CANCELADA',
    ejecutor: 'EMPLEADO',
    evento: 'solicitud_cancelada',
  },
  {
    origen: 'APROBADA',
    accion: 'EMITIR_INSTRUCCION',
    destino: 'PAGO_INSTRUIDO',
    ejecutor: 'SISTEMA',
    evento: 'solicitud_aprobada',
  },
  {
    origen: 'PAGO_INSTRUIDO',
    accion: 'CONFIRMAR_PAGO',
    destino: 'PAGADA',
    ejecutor: 'TESORERIA',
    evento: 'pago_confirmado',
  },
];

/** Busca la transición válida para un estado y una acción; null si no existe. */
export function buscarTransicion(
  origen: EstadoSolicitud,
  accion: AccionSolicitud,
): Transicion | null {
  return TRANSICIONES.find((t) => t.origen === origen && t.accion === accion) ?? null;
}
