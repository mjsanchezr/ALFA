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

export interface FilaUsuario {
  id: string;
  empresa_id: string | null;
  empleado_id: string | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

export const aUsuario = (f: FilaUsuario): Usuario => ({
  id: f.id,
  empresaId: f.empresa_id,
  empleadoId: f.empleado_id,
  email: f.email,
  rol: f.rol,
  activo: f.activo,
});

export interface FilaEmpresa {
  id: string;
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  activa: boolean;
}

export const COLUMNAS_EMPRESA = 'id, nombre, rif, perfil, moneda, activa';

export const aEmpresa = (f: FilaEmpresa): Empresa => ({
  id: f.id,
  nombre: f.nombre,
  rif: f.rif,
  perfil: f.perfil,
  moneda: f.moneda,
  activa: f.activa,
});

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

export interface FilaRegla {
  id: string;
  empresa_id: string;
  evento: EventoDominio;
  rol_destinatario: Destinatario;
  canal: CanalNotificacion;
}

export const aRegla = (f: FilaRegla): ReglaDeNotificacion => ({
  id: f.id,
  empresaId: f.empresa_id,
  evento: f.evento,
  rolDestinatario: f.rol_destinatario,
  canal: f.canal,
});
