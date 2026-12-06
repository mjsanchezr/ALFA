/**
 * Constantes de dominio de ALFA.
 *
 * Congeladas en el Sprint 0 junto con el modelo de datos
 * (backend/db/migrations/001_modelo_inicial.sql). Cualquier cambio aquí
 * es un cambio de contrato: requiere PR con revisión de los cuatro módulos.
 */

/** Perfil de empresa (RN-10). Grande: más de 30 personas. */
export const PERFILES_EMPRESA = ['GRANDE', 'PYME'] as const;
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
export type CodigoTipoAnticipo = (typeof CODIGOS_TIPO_ANTICIPO)[number];

/** Causales del Art. 144 LOTTT (RN-06). Catálogo fijo para prestaciones. */
export const CAUSALES_PRESTACIONES = [
  'VIVIENDA',
  'LIBERACION_HIPOTECA',
  'EDUCACION',
  'SALUD',
] as const;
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
export type TipoSoporte = (typeof TIPOS_SOPORTE)[number];

/** Soportes obligatorios del anticipo de prestaciones (RN-07). */
export const SOPORTES_REQUERIDOS_PRESTACIONES: readonly TipoSoporte[] = ['PLANILLA', 'PRESUPUESTO'];

/** Soportes que genera ALFA al enviar (la planilla, RN-07): el empleado no los adjunta. */
export const SOPORTES_GENERADOS: readonly TipoSoporte[] = ['PLANILLA'];

/** Restricciones de archivos de soporte (RF-SOL-03). */
export const SOPORTE_MAX_BYTES = 10 * 1024 * 1024;
export const SOPORTE_MIME_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png'] as const;

/** Canal por el que la empresa ejecuta el pago (RN-09). */
export const CANALES_PAGO = ['CONTABILIDAD', 'FIDEICOMISO'] as const;
export type CanalPago = (typeof CANALES_PAGO)[number];

/** Canales de notificación (CU-04). */
export const CANALES_NOTIFICACION = ['CORREO', 'APP'] as const;
export type CanalNotificacion = (typeof CANALES_NOTIFICACION)[number];

/** Estado de entrega de un aviso: PENDIENTE hasta enviarse, ENVIADO si salió bien, FALLIDO al agotar los reintentos. */
export const ESTADOS_ENVIO = ['PENDIENTE', 'ENVIADO', 'FALLIDO'] as const;
export type EstadoEnvio = (typeof ESTADOS_ENVIO)[number];

/** Reintentos máximos de un correo antes de marcarlo como fallido (RF-NOT-06). */
export const MAX_REINTENTOS_CORREO = 3;

/**
 * Versión vigente de la política de protección de datos que el empleado acepta
 * antes de su primera solicitud (RF-EMR-05). Si la política cambia, se sube la
 * versión y el empleado debe aceptarla de nuevo.
 */
export const VERSION_POLITICA_DATOS = '1.0';
