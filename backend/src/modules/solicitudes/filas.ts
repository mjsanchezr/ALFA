import type {
  CanalPago,
  EstadoSolicitud,
  InstruccionDePago,
  SolicitudDeAnticipo,
  SoporteDocumental,
  TipoSoporte,
} from '@alfa/shared';

/** Columnas de solicitud_anticipo. */
export const COLUMNAS_SOLICITUD =
  's.id, s.empresa_id, s.empleado_id, s.tipo_id, s.causal, s.monto_solicitado, s.monto_aprobable, s.estado, s.motivo_rechazo, s.fecha_creacion, s.fecha_actualizacion, s.fecha_envio, s.fecha_decision, s.fecha_pago';

export interface FilaSolicitud {
  id: string;
  empresa_id: string;
  empleado_id: string;
  tipo_id: string;
  causal: string;
  monto_solicitado: string;
  monto_aprobable: string | null;
  estado: EstadoSolicitud;
  motivo_rechazo: string | null;
  fecha_creacion: Date;
  fecha_actualizacion: Date;
  fecha_envio: Date | null;
  fecha_decision: Date | null;
  fecha_pago: Date | null;
}

const iso = (fecha: Date | null) => (fecha ? fecha.toISOString() : null);

export const aSolicitud = (f: FilaSolicitud): SolicitudDeAnticipo => ({
  id: f.id,
  empresaId: f.empresa_id,
  empleadoId: f.empleado_id,
  tipoId: f.tipo_id,
  causal: f.causal,
  montoSolicitado: f.monto_solicitado,
  montoAprobable: f.monto_aprobable,
  estado: f.estado,
  motivoRechazo: f.motivo_rechazo,
  fechaCreacion: f.fecha_creacion.toISOString(),
  fechaActualizacion: f.fecha_actualizacion.toISOString(),
  fechaEnvio: iso(f.fecha_envio),
  fechaDecision: iso(f.fecha_decision),
  fechaPago: iso(f.fecha_pago),
});

export const COLUMNAS_SOPORTE =
  'id, solicitud_id, tipo, nombre_archivo, tipo_mime, tamano_bytes, ruta_archivo, hash, fecha_carga';

export interface FilaSoporte {
  id: string;
  solicitud_id: string;
  tipo: TipoSoporte;
  nombre_archivo: string;
  tipo_mime: string;
  tamano_bytes: number;
  ruta_archivo: string;
  hash: string;
  fecha_carga: Date;
}

export type Soporte = SoporteDocumental;

export const aSoporte = (f: FilaSoporte): Soporte => ({
  id: f.id,
  solicitudId: f.solicitud_id,
  tipo: f.tipo,
  nombreArchivo: f.nombre_archivo,
  tipoMime: f.tipo_mime,
  tamanoBytes: f.tamano_bytes,
  hash: f.hash,
  fechaCarga: f.fecha_carga.toISOString(),
});

// Las fechas DATE se leen como texto para no correrlas por la zona horaria.
export const COLUMNAS_INSTRUCCION =
  'id, solicitud_id, monto, canal, fecha_emision, referencia_pago, fecha_confirmacion::text AS fecha_confirmacion, incidencia';

export interface FilaInstruccion {
  id: string;
  solicitud_id: string;
  monto: string;
  canal: CanalPago;
  fecha_emision: Date;
  referencia_pago: string | null;
  fecha_confirmacion: string | null;
  incidencia: string | null;
}

export const aInstruccion = (f: FilaInstruccion): InstruccionDePago => ({
  id: f.id,
  solicitudId: f.solicitud_id,
  monto: f.monto,
  canal: f.canal,
  fechaEmision: f.fecha_emision.toISOString(),
  referenciaPago: f.referencia_pago,
  fechaConfirmacion: f.fecha_confirmacion,
  incidencia: f.incidencia,
});
