/**
 * Capa de datos: forma de las filas tal como salen de PostgreSQL (snake_case) y funciones que las
 * convierten a los tipos de la API (camelCase, fechas ISO). Las usan las consultas del servicio.
 *
 * Diagramas: componentes (33), solicitudes/datos (src > modules > solicitudes); clases (21), cajas
 *   «utility» filas, FilaSolicitud, FilaSoporte, FilaInstruccion.
 */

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

/**
 * Fila de `solicitud_anticipo`; los NUMERIC llegan como texto para no perder céntimos.
 *
 * Diagramas: clases (21), caja FilaSolicitud, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)».
 */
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

/**
 * Convierte una fecha a texto en formato ISO; si no hay fecha, devuelve null.
 *
 * Secuencia: paso común de 8 recorridos. Por ejemplo, [SOL-01.30] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 30 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.29 backend/src/modules/solicitudes/datos/filas.ts:74 (aSolicitud)
 *   Después: SOL-01.31 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1498 (saldoVivo)
 *   Es el paso [SOL-01.30] [SOL-02.24] [SOL-05.68] [SOL-06.38] [SOL-07.46] [SOL-09.39] [SOL-11.13]
 *     [SOL-12.16]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista); componentes
 *   (33), solicitudes/datos (src > modules > solicitudes).
 */
const iso = (fecha: Date | null) => (fecha ? fecha.toISOString() : null);

/**
 * Convierte una fila de solicitud al tipo que devuelve la API.
 *
 * Secuencia: paso común de 8 recorridos. Por ejemplo, [SOL-01.29] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 29 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.28 backend/src/modules/solicitudes/dominio/montos.ts:63 (aMonto)
 *   Después: SOL-01.30 backend/src/modules/solicitudes/datos/filas.ts:59 (iso)
 *   Es el paso [SOL-01.29] [SOL-02.23] [SOL-05.67] [SOL-06.37] [SOL-07.45] [SOL-09.38] [SOL-11.12]
 *     [SOL-12.15]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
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

/** Columnas de soporte_documental (sin el contenido, que vive en el almacén de archivos). */
export const COLUMNAS_SOPORTE =
  'id, solicitud_id, tipo, nombre_archivo, tipo_mime, tamano_bytes, ruta_archivo, hash, fecha_carga';

/**
 * Fila de `soporte_documental`: metadatos del archivo; `ruta_archivo` es la clave en el almacén.
 *
 * Diagramas: clases (21), caja FilaSoporte, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)».
 */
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

/** Soporte tal como lo ve la API: sin la ruta interna del almacén. */
export type Soporte = SoporteDocumental;

/**
 * Convierte una fila de soporte al tipo de la API (oculta `ruta_archivo`).
 *
 * Secuencia: [SOL-03.22] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   22 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.21 backend/src/modules/solicitudes/dominio/cifrado.ts:121 (sha256)
 *   Después: SOL-03.23 backend/src/modules/solicitudes/datos/almacen.ts:206 (eliminar)
 *   También es [SOL-05.50] «Enviar la solicitud»; [SOL-06.39] «Descartar o cancelar la solicitud»;
 *     [SOL-07.47] «Aprobar o rechazar la solicitud»; [SOL-09.40] «Confirmar el pago»; [SOL-12.17]
 *     «Ver el detalle de la solicitud».
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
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

/**
 * Fila de `instruccion_pago`: la orden de pago que se emite al aprobar.
 *
 * Diagramas: clases (21), caja FilaInstruccion, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)».
 */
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

/**
 * Convierte una fila de instrucción de pago al tipo de la API.
 *
 * Secuencia: [SOL-05.69] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   69 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.68 backend/src/modules/solicitudes/datos/filas.ts:59 (iso)
 *   Después: la respuesta vuelve a SOL-05.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:665 (enviar)
 *   También es [SOL-06.40] «Descartar o cancelar la solicitud»; [SOL-07.48] «Aprobar o rechazar la
 *     solicitud»; [SOL-09.41] «Confirmar el pago»; [SOL-12.18] «Ver el detalle de la solicitud».
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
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
