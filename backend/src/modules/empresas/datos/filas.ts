// Capa de datos: forma de las filas SQL (snake_case) y conversión a los tipos de la API (camelCase) de `@alfa/shared`.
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

/** Fila de `usuario` sin la columna `hash_clave`. */
export interface FilaUsuario {
  id: string;
  empresa_id: string | null;
  empleado_id: string | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

/** Convierte una fila SQL de usuario al tipo de la API. */
export const aUsuario = (f: FilaUsuario): Usuario => ({
  id: f.id,
  empresaId: f.empresa_id,
  empleadoId: f.empleado_id,
  email: f.email,
  rol: f.rol,
  activo: f.activo,
});

/** Fila de la tabla `empresa`. */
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

/** Convierte una fila SQL de empresa al tipo de la API. */
export const aEmpresa = (f: FilaEmpresa): Empresa => ({
  id: f.id,
  nombre: f.nombre,
  rif: f.rif,
  perfil: f.perfil,
  moneda: f.moneda,
  activa: f.activa,
});

/** Fila de `tipo_anticipo`; los topes son texto porque PostgreSQL devuelve NUMERIC como cadena (sin perder decimales). */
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

/** Convierte una fila SQL de tipo de anticipo al tipo de la API. */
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

/** Fila de `regla_notificacion`: a quién (rol) y por qué canal se avisa cada evento. */
export interface FilaRegla {
  id: string;
  empresa_id: string;
  evento: EventoDominio;
  rol_destinatario: Destinatario;
  canal: CanalNotificacion;
}

/** Convierte una fila SQL de regla de notificación al tipo de la API. */
export const aRegla = (f: FilaRegla): ReglaDeNotificacion => ({
  id: f.id,
  empresaId: f.empresa_id,
  evento: f.evento,
  rolDestinatario: f.rol_destinatario,
  canal: f.canal,
});
