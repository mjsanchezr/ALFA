/**
 * Eventos de dominio que cruzan módulos: CU-01 Solicitudes los publica y CU-04 Notificaciones
 * los consume para generar avisos y correos. También define quién recibe cada aviso por defecto.
 *
 * Diagramas: paquete «@alfa/shared» (tipos y constantes comunes al frontend y al backend); clases
 *   (21), fila «Entidades y enumeraciones», cajas EventoDominio, EventoSolicitud, Destinatario.
 */
import type { PerfilEmpresa, Rol } from './dominio';

/**
 * Eventos internos que publica CU-01 Solicitudes y consume CU-04 Notificaciones
 * (sección 13). `solicitud_cancelada` cubre el aviso "RRHH: cancelación"
 * de la máquina de estados.
 */
export const EVENTOS_DOMINIO = [
  'solicitud_en_revision',
  'solicitud_aprobada',
  'solicitud_rechazada',
  'solicitud_cancelada',
  'pago_confirmado',
] as const;
/**
 * Evento que publica el módulo de solicitudes cuando una solicitud cambia: en revisión, aprobada,
 * rechazada, cancelada o pago confirmado.
 *
 * Diagramas: clases (21), caja «enumeration» EventoDominio, fila «Entidades y enumeraciones»,
 *   columna «Notificaciones (CU-04)».
 */
export type EventoDominio = (typeof EVENTOS_DOMINIO)[number];

/**
 * Mensaje que CU-01 publica en el bus cuando una solicitud cambia de estado; CU-04 lo convierte en avisos.
 *
 * Diagramas: clases (21), caja «modelo» EventoSolicitud, fila «Entidades y enumeraciones», columna
 *   «Notificaciones (CU-04)».
 */
export interface EventoSolicitud {
  evento: EventoDominio;
  empresaId: string;
  solicitudId: string;
  empleadoId: string;
  /** Motivo de rechazo, obligatorio en `solicitud_rechazada` (RN-08). */
  motivo?: string;
  ocurridoEn: string;
}

/**
 * Destinatario especial: el empleado dueño de la solicitud.
 *
 * Diagramas: clases (21), caja «type» Destinatario, fila «Entidades y enumeraciones», columna
 *   «Notificaciones (CU-04)».
 */
export type Destinatario = Rol | 'EMPLEADO_SOLICITANTE';

/**
 * Destinatarios por defecto de cada evento según el perfil (RN-10, tabla de CU-04).
 * Cada empresa puede modificarlos (RF-EMR-07 / RF-NOT-07); estos valores
 * se cargan como ReglaDeNotificacion al registrar la empresa.
 */
export const DESTINATARIOS_POR_DEFECTO: Record<
  PerfilEmpresa,
  Record<EventoDominio, readonly Destinatario[]>
> = {
  GRANDE: {
    solicitud_en_revision: ['ADMIN_RRHH'],
    solicitud_aprobada: ['TESORERIA', 'FINANZAS', 'EMPLEADO_SOLICITANTE'],
    solicitud_rechazada: ['EMPLEADO_SOLICITANTE'],
    solicitud_cancelada: ['ADMIN_RRHH'],
    pago_confirmado: ['FINANZAS', 'EMPLEADO_SOLICITANTE'],
  },
  PYME: {
    solicitud_en_revision: ['ADMIN_RRHH'],
    solicitud_aprobada: ['TESORERIA', 'FINANZAS', 'EMPLEADO_SOLICITANTE'],
    solicitud_rechazada: ['EMPLEADO_SOLICITANTE'],
    solicitud_cancelada: ['ADMIN_RRHH'],
    pago_confirmado: ['FINANZAS', 'EMPLEADO_SOLICITANTE'],
  },
};
