/**
 * Constantes de dominio de ALFA.
 *
 * Congeladas en el Sprint 0 junto con el modelo de datos
 * (backend/db/migrations/001_modelo_inicial.sql). Cualquier cambio aquí
 * es un cambio de contrato: requiere PR con revisión de los cuatro módulos.
 *
 * Diagramas: paquete «@alfa/shared» (tipos y constantes comunes al frontend y al backend); clases
 *   (21), fila «Entidades y enumeraciones», cajas PerfilEmpresa, Rol, CodigoTipoAnticipo,
 *   CausalPrestaciones, TipoSoporte, CanalPago, CanalNotificacion, EstadoEnvio.
 */

/** Perfil de empresa (RN-10). Grande: más de 30 personas. */
export const PERFILES_EMPRESA = ['GRANDE', 'PYME'] as const;
/**
 * Perfil de una empresa: GRANDE o PYME.
 *
 * Diagramas: clases (21), caja «enumeration» PerfilEmpresa, fila «Entidades y enumeraciones»,
 *   columna «Empresas y seguridad (CU-02)».
 */
export type PerfilEmpresa = (typeof PERFILES_EMPRESA)[number];

/**
 * Roles del sistema (sección 6 - Actores).
 * En una pyme, TESORERIA lo cumple Administración y FINANZAS lo cumple Gerencia.
 */
export const ROLES = [
  'EMPLEADO',
  'ADMIN_RRHH',
  'TESORERIA',
  'FINANZAS',
  'ADMIN_PLATAFORMA',
] as const;
/**
 * Rol de un usuario del sistema: empleado, administrador de RRHH, Tesorería, Finanzas o
 * administrador de la plataforma.
 *
 * Diagramas: clases (21), caja «enumeration» Rol, fila «Entidades y enumeraciones», columna
 *   «Empresas y seguridad (CU-02)».
 */
export type Rol = (typeof ROLES)[number];

/** Nombre visible de cada rol según el perfil de la empresa. */
export const ETIQUETA_ROL: Record<PerfilEmpresa, Record<Rol, string>> = {
  GRANDE: {
    EMPLEADO: 'Empleado',
    ADMIN_RRHH: 'Administrador de RRHH',
    TESORERIA: 'Tesorería',
    FINANZAS: 'Finanzas',
    ADMIN_PLATAFORMA: 'Administrador de la plataforma',
  },
  PYME: {
    EMPLEADO: 'Empleado',
    ADMIN_RRHH: 'Administrador de RRHH',
    TESORERIA: 'Administración',
    FINANZAS: 'Gerencia',
    ADMIN_PLATAFORMA: 'Administrador de la plataforma',
  },
};

/** Códigos de tipo de anticipo. Solo PRESTACIONES viene precargado (RF-EMR-02). */
export const CODIGOS_TIPO_ANTICIPO = ['PRESTACIONES', 'JORNADA_EXTENDIDA', 'VIATICOS'] as const;
/**
 * Código de un tipo de anticipo: prestaciones, jornada extendida o viáticos.
 *
 * Diagramas: clases (21), caja «enumeration» CodigoTipoAnticipo, fila «Entidades y enumeraciones»,
 *   columna «Empresas y seguridad (CU-02)».
 */
export type CodigoTipoAnticipo = (typeof CODIGOS_TIPO_ANTICIPO)[number];

/** Causales del Art. 144 LOTTT (RN-06). Catálogo fijo para prestaciones. */
export const CAUSALES_PRESTACIONES = [
  'VIVIENDA',
  'LIBERACION_HIPOTECA',
  'EDUCACION',
  'SALUD',
] as const;
/**
 * Causal por la que se pide un anticipo de prestaciones: vivienda, liberación de hipoteca,
 * educación o salud.
 *
 * Diagramas: clases (21), caja «enumeration» CausalPrestaciones, fila «Entidades y enumeraciones»,
 *   columna «Solicitudes (CU-01)».
 */
export type CausalPrestaciones = (typeof CAUSALES_PRESTACIONES)[number];

/** Texto visible de cada causal de prestaciones (RN-06). */
export const ETIQUETA_CAUSAL: Record<CausalPrestaciones, string> = {
  VIVIENDA: 'Vivienda (construcción, adquisición, mejora o reparación)',
  LIBERACION_HIPOTECA: 'Liberación de hipoteca',
  EDUCACION: 'Educación',
  SALUD: 'Atención médica y hospitalaria',
};

/** Tipos de soporte documental. */
export const TIPOS_SOPORTE = ['PLANILLA', 'PRESUPUESTO', 'FACTURA', 'RECIBO'] as const;
/**
 * Tipo de soporte documental de una solicitud: planilla, presupuesto, factura o recibo.
 *
 * Diagramas: clases (21), caja «enumeration» TipoSoporte, fila «Entidades y enumeraciones», columna
 *   «Solicitudes (CU-01)».
 */
export type TipoSoporte = (typeof TIPOS_SOPORTE)[number];

/** Soportes obligatorios del anticipo de prestaciones (RN-07). */
export const SOPORTES_REQUERIDOS_PRESTACIONES: readonly TipoSoporte[] = ['PLANILLA', 'PRESUPUESTO'];

/** Soportes que genera ALFA al enviar (la planilla, RN-07): el empleado no los adjunta. */
export const SOPORTES_GENERADOS: readonly TipoSoporte[] = ['PLANILLA'];

/** Restricciones de archivos de soporte (RF-SOL-03). */
export const SOPORTE_MAX_BYTES = 10 * 1024 * 1024;
/**
 * Tipos de archivo que se aceptan como soporte: PDF, JPEG y PNG.
 */
export const SOPORTE_MIME_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png'] as const;

/** Canal por el que la empresa ejecuta el pago (RN-09). */
export const CANALES_PAGO = ['CONTABILIDAD', 'FIDEICOMISO'] as const;
/**
 * Canal por el que la empresa ejecuta el pago: contabilidad o fideicomiso.
 *
 * Diagramas: clases (21), caja «enumeration» CanalPago, fila «Entidades y enumeraciones», columna
 *   «Solicitudes (CU-01)».
 */
export type CanalPago = (typeof CANALES_PAGO)[number];

/** Canales de notificación (CU-04). */
export const CANALES_NOTIFICACION = ['CORREO', 'APP'] as const;
/**
 * Canal por el que llega una notificación: correo o la aplicación.
 *
 * Diagramas: clases (21), caja «enumeration» CanalNotificacion, fila «Entidades y enumeraciones»,
 *   columna «Notificaciones (CU-04)».
 */
export type CanalNotificacion = (typeof CANALES_NOTIFICACION)[number];

/** Estado de entrega de un aviso: PENDIENTE hasta enviarse, ENVIADO si salió bien, FALLIDO al agotar los reintentos. */
export const ESTADOS_ENVIO = ['PENDIENTE', 'ENVIADO', 'FALLIDO'] as const;
/**
 * Estado de entrega de un aviso: pendiente, enviado o fallido.
 *
 * Diagramas: clases (21), caja «enumeration» EstadoEnvio, fila «Entidades y enumeraciones», columna
 *   «Notificaciones (CU-04)».
 */
export type EstadoEnvio = (typeof ESTADOS_ENVIO)[number];

/** Reintentos máximos de un correo antes de marcarlo como fallido (RF-NOT-06). */
export const MAX_REINTENTOS_CORREO = 3;

/**
 * Versión vigente de la política de protección de datos que el empleado acepta
 * antes de su primera solicitud (RF-EMR-05). Si la política cambia, se sube la
 * versión y el empleado debe aceptarla de nuevo.
 */
export const VERSION_POLITICA_DATOS = '1.0';
