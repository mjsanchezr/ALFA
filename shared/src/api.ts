/**
 * Tipos de las respuestas de la API. Reflejan los esquemas de
 * docs/api/openapi.yaml; si cambias uno, cambia el otro en el mismo PR.
 *
 * Los montos viajan como string decimal con dos cifras ("1500.00")
 * para no perder exactitud al céntimo (RNF-08).
 */
import type {
  CanalNotificacion,
  CanalPago,
  CodigoTipoAnticipo,
  EstadoEnvio,
  PerfilEmpresa,
  Rol,
  TipoSoporte,
} from './dominio';
import type { EstadoSolicitud } from './estados';
import type { EventoDominio, Destinatario } from './eventos';

export type Monto = string;
export type Uuid = string;
export type FechaIso = string;

export interface Paginado<T> {
  datos: T[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

export interface ErrorApi {
  codigo: string;
  mensaje: string;
  detalles?: unknown;
}

export interface Empresa {
  id: Uuid;
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  activa: boolean;
}

export interface TipoDeAnticipo {
  id: Uuid;
  empresaId: Uuid;
  codigo: CodigoTipoAnticipo;
  nombre: string;
  baseLegal: string | null;
  topePorcentaje: string | null;
  topeMonto: Monto | null;
  causalesPermitidas: string[];
  soportesRequeridos: TipoSoporte[];
  activo: boolean;
}

export interface ReglaDeNotificacion {
  id: Uuid;
  empresaId: Uuid;
  evento: EventoDominio;
  rolDestinatario: Destinatario;
  canal: CanalNotificacion;
}

export interface Usuario {
  id: Uuid;
  empresaId: Uuid | null;
  empleadoId: Uuid | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

export interface Empleado {
  id: Uuid;
  empresaId: Uuid;
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegral: Monto;
  fechaIngreso: string;
  activo: boolean;
}

export interface SaldoDisponible {
  empleadoId: Uuid;
  tipoId: Uuid;
  garantiaAcumulada: Monto;
  tope: Monto;
  montoAnticipado: Monto;
  montoComprometido: Monto;
  montoDisponible: Monto;
  fechaCalculo: FechaIso;
}

export interface SoporteDocumental {
  id: Uuid;
  solicitudId: Uuid;
  tipo: TipoSoporte;
  nombreArchivo: string;
  tipoMime: string;
  tamanoBytes: number;
  hash: string;
  fechaCarga: FechaIso;
}

export interface InstruccionDePago {
  id: Uuid;
  solicitudId: Uuid;
  monto: Monto;
  canal: CanalPago;
  fechaEmision: FechaIso;
  referenciaPago: string | null;
  fechaConfirmacion: string | null;
  incidencia: string | null;
}

export interface SolicitudDeAnticipo {
  id: Uuid;
  empresaId: Uuid;
  empleadoId: Uuid;
  tipoId: Uuid;
  causal: string;
  montoSolicitado: Monto;
  montoAprobable: Monto | null;
  estado: EstadoSolicitud;
  motivoRechazo: string | null;
  fechaCreacion: FechaIso;
  fechaActualizacion: FechaIso;
  /** Recorrido de la solicitud: cuándo se envió, cuándo decidió RRHH y cuándo se pagó. */
  fechaEnvio?: FechaIso | null;
  fechaDecision?: FechaIso | null;
  fechaPago?: FechaIso | null;
  soportes?: SoporteDocumental[];
  instruccionPago?: InstruccionDePago | null;
  /** Datos básicos del solicitante, para las bandejas de RRHH y Tesorería (los aporta CU-03). */
  empleado?: ResumenEmpleado | null;
}

export interface ResumenEmpleado {
  id: Uuid;
  nombre: string;
  cedula: string;
  area: string;
}

/** Respuesta al crear o editar un borrador: el saldo y el ajuste se ven antes de enviar (RF-SOL-02). */
export interface SolicitudConVistaPrevia extends SolicitudDeAnticipo {
  saldo: SaldoDisponible;
  /** true si lo solicitado supera el disponible y el monto aprobable se ajustó (RN-04). */
  montoAjustado: boolean;
}

export interface Notificacion {
  id: Uuid;
  usuarioId: Uuid;
  solicitudId: Uuid | null;
  evento: EventoDominio;
  canal: CanalNotificacion;
  titulo: string;
  mensaje: string;
  estadoEnvio: EstadoEnvio;
  leida: boolean;
  fechaCreacion: FechaIso;
}

/**
 * Notificación que RRHH envía a todo el personal de su empresa (épica Gestión de
 * notificaciones, Brief v1.1). No es un aviso de solicitud: esos son `Notificacion`.
 */
export interface Comunicado {
  id: Uuid;
  titulo: string;
  mensaje: string;
  fechaCreacion: FechaIso;
  /** Fecha de la última corrección; null si nunca se modificó. */
  fechaEdicion: FechaIso | null;
}

/** Lo que ve RRHH de una notificación que envió: a cuántos les llegó y cuántos la leyeron. */
export interface ComunicadoEnviado extends Comunicado {
  autorId: Uuid;
  destinatarios: number;
  lecturas: number;
}

/** Lo que ve cada persona de la empresa en su bandeja. */
export interface ComunicadoRecibido extends Comunicado {
  leido: boolean;
}
