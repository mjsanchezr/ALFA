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
export type EventoDominio = (typeof EVENTOS_DOMINIO)[number];

export interface EventoSolicitud {
  evento: EventoDominio;
  empresaId: string;
  solicitudId: string;
  empleadoId: string;
  /** Motivo de rechazo, obligatorio en `solicitud_rechazada` (RN-08). */
  motivo?: string;
  ocurridoEn: string;
}

/** Destinatario especial: el empleado dueño de la solicitud. */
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
