// Capa de datos: forma de las filas SQL (snake_case) y conversión a los tipos de la API (camelCase) de `@alfa/shared`.
// Diagramas: componentes (33), empresas/datos (src > modules > empresas); clases (21), cajas
//   «utility» filas, FilaUsuario, FilaEmpresa, FilaTipo, FilaRegla.
import type {
  CanalNotificacion,
  CodigoTipoAnticipo,
  Destinatario,
  Empresa,
  EventoDominio,
  PerfilEmpresa,
  ReglaDeNotificacion,
  Rol,
  TipoDeAnticipo,
  TipoSoporte,
  Usuario,
} from '@alfa/shared';

/** Columnas de `usuario` que se pueden devolver (nunca hash_clave). */
export const COLUMNAS_USUARIO = 'u.id, u.empresa_id, u.empleado_id, u.email, u.rol, u.activo';

/**
 * Fila de `usuario` sin la columna `hash_clave`.
 *
 * Diagramas: clases (21), caja FilaUsuario, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface FilaUsuario {
  id: string;
  empresa_id: string | null;
  empleado_id: string | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

/**
 * Convierte una fila SQL de usuario al tipo de la API.
 *
 * Secuencia: [USU-01.13] recorrido «Listar los usuarios de la empresa» (GET
 *   /api/empresas/:id/usuarios), paso 13 de 14.
 *   Usuarios de la empresa (épica Gestión de empresas).
 *   Antes:   USU-01.12 backend/src/modules/empresas/servicios/servicio-usuarios.ts:121 (listar)
 *   Después: USU-01.14 backend/src/shared/http/paginacion.ts:65 (paginar)
 *   También es [USU-02.18] «Crear un usuario de la empresa»; [USU-03.13] «Cambiar el rol o el
 *     estado de un usuario»; [USU-04.10] «Desactivar a un usuario»; [ACC-01.09] «Iniciar sesión»;
 *     [ACC-02.07] «Leer los datos del usuario con sesión».
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
 */
export const aUsuario = (f: FilaUsuario): Usuario => ({
  id: f.id,
  empresaId: f.empresa_id,
  empleadoId: f.empleado_id,
  email: f.email,
  rol: f.rol,
  activo: f.activo,
});

/**
 * Fila de la tabla `empresa`.
 *
 * Diagramas: clases (21), caja FilaEmpresa, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface FilaEmpresa {
  id: string;
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  activa: boolean;
}

/** Columnas de `empresa` que se seleccionan en las consultas. */
export const COLUMNAS_EMPRESA = 'id, nombre, rif, perfil, moneda, activa';

/**
 * Convierte una fila SQL de empresa al tipo de la API.
 *
 * Secuencia: paso común de 10 recorridos. Por ejemplo, [EMR-01.11] «Registrar la empresa» (POST
 *   /api/empresas), paso 11 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-01.10 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 *   Después: EMR-01.12 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 *   Es el paso [SOL-05.22] [SOL-10.14] [EMR-01.11] [EMR-02.09] [EMR-03.12] [EMR-04.12] [EMR-05.10]
 *     [EMR-06.12] [EMR-07.17] [EMR-09.12]. Para seguir otro recorrido, busca su código con el
 *     número siguiente.
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
 */
export const aEmpresa = (f: FilaEmpresa): Empresa => ({
  id: f.id,
  nombre: f.nombre,
  rif: f.rif,
  perfil: f.perfil,
  moneda: f.moneda,
  activa: f.activa,
});

/**
 * Fila de `tipo_anticipo`; los topes son texto porque PostgreSQL devuelve NUMERIC como cadena (sin perder decimales).
 *
 * Diagramas: clases (21), caja FilaTipo, fila «Funciones de apoyo», columna «Empresas y seguridad
 *   (CU-02)».
 */
export interface FilaTipo {
  id: string;
  empresa_id: string;
  codigo: CodigoTipoAnticipo;
  nombre: string;
  base_legal: string | null;
  tope_porcentaje: string | null;
  tope_monto: string | null;
  causales_permitidas: string[];
  soportes_requeridos: TipoSoporte[];
  activo: boolean;
}

// pg no sabe leer arreglos de enumerados (tipo_soporte[]): se convierten a text[].
export const COLUMNAS_TIPO =
  'id, empresa_id, codigo, nombre, base_legal, tope_porcentaje, tope_monto, causales_permitidas, soportes_requeridos::text[] AS soportes_requeridos, activo';

/**
 * Convierte una fila SQL de tipo de anticipo al tipo de la API.
 *
 * Secuencia: paso común de 9 recorridos. Por ejemplo, [EMR-04.13] «Listar los tipos de anticipo de
 *   la empresa» (GET /api/empresas/:id/tipos-anticipo), paso 13 de 13.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-04.12 backend/src/modules/empresas/datos/filas.ts:91 (aEmpresa)
 *   Después: la respuesta vuelve a EMR-04.01 frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51 (SaldoEmpleado)
 *   Es el paso [SOL-01.15] [SOL-05.17] [SOL-10.16] [SOL-13.16] [SOL-14.15] [EMP-01.12] [EMP-05.13]
 *     [EMR-04.13] [EMR-07.18]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
 */
export const aTipo = (f: FilaTipo): TipoDeAnticipo => ({
  id: f.id,
  empresaId: f.empresa_id,
  codigo: f.codigo,
  nombre: f.nombre,
  baseLegal: f.base_legal,
  topePorcentaje: f.tope_porcentaje,
  topeMonto: f.tope_monto,
  causalesPermitidas: f.causales_permitidas,
  soportesRequeridos: f.soportes_requeridos,
  activo: f.activo,
});

/**
 * Fila de `regla_notificacion`: a quién (rol) y por qué canal se avisa cada evento.
 *
 * Diagramas: clases (21), caja FilaRegla, fila «Funciones de apoyo», columna «Empresas y seguridad
 *   (CU-02)».
 */
export interface FilaRegla {
  id: string;
  empresa_id: string;
  evento: EventoDominio;
  rol_destinatario: Destinatario;
  canal: CanalNotificacion;
}

/**
 * Convierte una fila SQL de regla de notificación al tipo de la API.
 *
 * Secuencia: [EMR-05.11] recorrido «Consultar a quién se avisa en cada evento» (GET
 *   /api/empresas/:id/reglas-notificacion), paso 11 de 11.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-05.10 backend/src/modules/empresas/datos/filas.ts:91 (aEmpresa)
 *   Después: la respuesta vuelve a EMR-05.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
 * Diagramas: clases (21), caja «utility» filas, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
 */
export const aRegla = (f: FilaRegla): ReglaDeNotificacion => ({
  id: f.id,
  empresaId: f.empresa_id,
  evento: f.evento,
  rolDestinatario: f.rol_destinatario,
  canal: f.canal,
});
