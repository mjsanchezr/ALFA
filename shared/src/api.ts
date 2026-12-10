/**
 * Tipos de las respuestas de la API. Reflejan los esquemas de
 * docs/api/openapi.yaml; si cambias uno, cambia el otro en el mismo PR.
 *
 * Los montos viajan como string decimal con dos cifras ("1500.00")
 * para no perder exactitud al céntimo (RNF-08).
 *
 * Diagramas: paquete «@alfa/shared» (tipos y constantes comunes al frontend y al backend); clases
 *   (21), fila «Entidades y enumeraciones», cajas Paginado, ErrorApi, Empresa, TipoDeAnticipo,
 *   ReglaDeNotificacion, Usuario, Empleado, SaldoDisponible y 9 más.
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

/** Monto en dinero como texto decimal con dos cifras ("1500.00"). */
export type Monto = string;
/** Identificador único (UUID) de cualquier registro. */
export type Uuid = string;
/** Fecha y hora en formato ISO 8601 (por ejemplo "2026-10-07T14:30:00.000Z"). */
export type FechaIso = string;

/**
 * Envoltorio común de los listados: una página de datos más el total de registros.
 *
 * Diagramas: clases (21), caja «modelo» Paginado, fila «Entidades y enumeraciones», columna «Común
 *   a todos los módulos».
 */
export interface Paginado<T> {
  datos: T[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

/**
 * Forma de todo error que devuelve la API; `codigo` es estable y sirve al frontend para decidir qué mostrar.
 *
 * Diagramas: clases (21), caja «modelo» ErrorApi, fila «Entidades y enumeraciones», columna «Común
 *   a todos los módulos».
 */
export interface ErrorApi {
  codigo: string;
  mensaje: string;
  detalles?: unknown;
}

/**
 * Empresa cliente de ALFA. Cada empresa es un inquilino aislado de las demás (multiempresa).
 *
 * Diagramas: clases (21), caja «modelo» Empresa, fila «Entidades y enumeraciones», columna
 *   «Empresas y seguridad (CU-02)».
 */
export interface Empresa {
  id: Uuid;
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  activa: boolean;
}

/**
 * Tipo de anticipo que una empresa ofrece (por ahora el de prestaciones, Art. 144 LOTTT), con su tope y soportes exigidos.
 *
 * Diagramas: clases (21), caja «modelo» TipoDeAnticipo, fila «Entidades y enumeraciones», columna
 *   «Empresas y seguridad (CU-02)».
 */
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

/**
 * Regla que dice a qué rol y por qué canal se avisa cuando ocurre un evento en una empresa (RF-NOT-07).
 *
 * Diagramas: clases (21), caja «modelo» ReglaDeNotificacion, fila «Entidades y enumeraciones»,
 *   columna «Empresas y seguridad (CU-02)».
 */
export interface ReglaDeNotificacion {
  id: Uuid;
  empresaId: Uuid;
  evento: EventoDominio;
  rolDestinatario: Destinatario;
  canal: CanalNotificacion;
}

/**
 * Cuenta de acceso al sistema. `empresaId` y `empleadoId` son null para el ADMIN_PLATAFORMA, que no pertenece a ninguna empresa.
 *
 * Diagramas: clases (21), caja «modelo» Usuario, fila «Entidades y enumeraciones», columna
 *   «Empresas y seguridad (CU-02)».
 */
export interface Usuario {
  id: Uuid;
  empresaId: Uuid | null;
  empleadoId: Uuid | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

/**
 * Persona que trabaja en una empresa; `salarioIntegral` es la base del cálculo de su garantía de prestaciones.
 *
 * Diagramas: clases (21), caja «modelo» Empleado, fila «Entidades y enumeraciones», columna
 *   «Empleados (CU-03)».
 */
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

/**
 * Cuánto puede pedir un empleado: garantía acumulada, tope del 75 % (Art. 144 LOTTT),
 * lo ya anticipado, lo comprometido en solicitudes en curso y el disponible resultante.
 *
 * Diagramas: clases (21), caja «modelo» SaldoDisponible, fila «Entidades y enumeraciones», columna
 *   «Empleados (CU-03)».
 */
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

/**
 * Documento que acompaña una solicitud (planilla, presupuesto, factura o recibo); `hash` permite detectar alteraciones.
 *
 * Diagramas: clases (21), caja «modelo» SoporteDocumental, fila «Entidades y enumeraciones»,
 *   columna «Solicitudes (CU-01)».
 */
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

/**
 * Orden de pago que se genera al aprobar la solicitud; Tesorería la confirma con la referencia del pago.
 *
 * Diagramas: clases (21), caja «modelo» InstruccionDePago, fila «Entidades y enumeraciones»,
 *   columna «Solicitudes (CU-01)».
 */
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

/**
 * Solicitud de anticipo de prestaciones de un empleado. `montoAprobable` es lo que el
 * sistema permite pagar (puede ser menor al solicitado); `estado` sigue la máquina de estados.
 *
 * Diagramas: clases (21), caja «modelo» SolicitudDeAnticipo, fila «Entidades y enumeraciones»,
 *   columna «Solicitudes (CU-01)».
 */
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

/**
 * Datos mínimos de un empleado para mostrar en listados sin cargar todo su registro.
 *
 * Diagramas: clases (21), caja «modelo» ResumenEmpleado, fila «Entidades y enumeraciones», columna
 *   «Empleados (CU-03)».
 */
export interface ResumenEmpleado {
  id: Uuid;
  nombre: string;
  cedula: string;
  area: string;
}

/**
 * Respuesta al crear o editar un borrador: el saldo y el ajuste se ven antes de enviar (RF-SOL-02).
 *
 * Diagramas: clases (21), caja «modelo» SolicitudConVistaPrevia, fila «Entidades y enumeraciones»,
 *   columna «Solicitudes (CU-01)».
 */
export interface SolicitudConVistaPrevia extends SolicitudDeAnticipo {
  saldo: SaldoDisponible;
  /** true si lo solicitado supera el disponible y el monto aprobable se ajustó (RN-04). */
  montoAjustado: boolean;
}

/**
 * Aviso interno (de bandeja o de correo) que se genera cuando una solicitud cambia de estado.
 *
 * Diagramas: clases (21), caja «modelo» Notificacion, fila «Entidades y enumeraciones», columna
 *   «Notificaciones (CU-04)».
 */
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
 *
 * Diagramas: clases (21), caja «modelo» Comunicado, fila «Entidades y enumeraciones», columna
 *   «Notificaciones (CU-04)».
 */
export interface Comunicado {
  id: Uuid;
  titulo: string;
  mensaje: string;
  fechaCreacion: FechaIso;
  /** Fecha de la última corrección; null si nunca se modificó. */
  fechaEdicion: FechaIso | null;
}

/**
 * Lo que ve RRHH de una notificación que envió: a cuántos les llegó y cuántos la leyeron.
 *
 * Diagramas: clases (21), caja «modelo» ComunicadoEnviado, fila «Entidades y enumeraciones»,
 *   columna «Notificaciones (CU-04)».
 */
export interface ComunicadoEnviado extends Comunicado {
  autorId: Uuid;
  destinatarios: number;
  lecturas: number;
}

/**
 * Lo que ve cada persona de la empresa en su bandeja.
 *
 * Diagramas: clases (21), caja «modelo» ComunicadoRecibido, fila «Entidades y enumeraciones»,
 *   columna «Notificaciones (CU-04)».
 */
export interface ComunicadoRecibido extends Comunicado {
  leido: boolean;
}
