import type {
  Empresa,
  EventoDominio,
  ReglaDeNotificacion,
  Rol,
  TipoDeAnticipo,
  Usuario,
} from '@alfa/shared';
import type { Consultor } from '../../shared/db/transaccion';

/** Entrada del registro de auditoría inmutable (RF-EMR-06). */
export interface EntradaAuditoria {
  empresaId: string | null;
  usuarioId: string | null;
  accion: 'LOGIN' | 'CAMBIO_ESTADO' | 'CAMBIO_CONFIG' | 'DESCARGA_SOPORTE' | (string & {});
  entidad: string;
  entidadId?: string;
  detalle?: Record<string, unknown>;
}

/**
 * Contrato de CU-02 Empresas + seguridad hacia los demás módulos.
 * Responsable: Marcel Garavito.
 * Consumidores: CU-01 (tipos, roles, auditoría, consentimiento),
 *               CU-03 (roles), CU-04 (reglas y usuarios destinatarios).
 */
export interface ServicioEmpresas {
  obtenerEmpresa(empresaId: string): Promise<Empresa | null>;
  obtenerTipoAnticipo(empresaId: string, tipoId: string): Promise<TipoDeAnticipo | null>;
  /** Todos los tipos de anticipo de la empresa, activos e inactivos, ordenados por código. */
  listarTiposAnticipo(empresaId: string): Promise<TipoDeAnticipo[]>;
  listarReglas(empresaId: string, evento: EventoDominio): Promise<ReglaDeNotificacion[]>;
  listarUsuariosPorRol(empresaId: string, rol: Rol): Promise<Usuario[]>;
  /** Usuario vinculado a un empleado, si tiene cuenta. */
  obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string): Promise<Usuario | null>;
  tieneConsentimiento(usuarioId: string): Promise<boolean>;
  /**
   * Con `consultor` (el cliente de una transacción), la entrada se escribe dentro de esa
   * transacción: si el cambio se revierte, la auditoría también, y viceversa.
   */
  registrarAuditoria(entrada: EntradaAuditoria, consultor?: Consultor): Promise<void>;
}
