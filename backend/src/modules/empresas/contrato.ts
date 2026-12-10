// Contrato público de CU-02 hacia los demás módulos: solo interfaces, sin lógica. Implementado por `ServicioEmpresasPg` y `ServicioEmpresasMock`.
// Diagramas: componentes (33), Archivos propios de empresas/ (src > modules > empresas); clases
//   (21), cajas EntradaAuditoria, «interface» ServicioEmpresas.
import type {
  Empresa,
  EventoDominio,
  ReglaDeNotificacion,
  Rol,
  TipoDeAnticipo,
  Usuario,
} from '@alfa/shared';
import type { Consultor } from '../../shared/db/transaccion';

/**
 * Entrada del registro de auditoría inmutable (RF-EMR-06).
 *
 * Diagramas: clases (21), caja EntradaAuditoria, fila «Datos de entrada y salida (DTO)», columna
 *   «Empresas y seguridad (CU-02)».
 */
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
 *
 * Diagramas: clases (21), caja «interface» ServicioEmpresas, fila «Contratos», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface ServicioEmpresas {
  /** Empresa por id, o null si no existe. */
  obtenerEmpresa(empresaId: string): Promise<Empresa | null>;
  /** Tipo de anticipo de la empresa; filtra por `empresaId` para que nadie lea el de otra empresa (RN-13). */
  obtenerTipoAnticipo(empresaId: string, tipoId: string): Promise<TipoDeAnticipo | null>;
  /** Todos los tipos de anticipo de la empresa, activos e inactivos, ordenados por código. */
  listarTiposAnticipo(empresaId: string): Promise<TipoDeAnticipo[]>;
  /** Reglas de aviso de la empresa para un evento: a qué rol y por qué canal se notifica (RN-10). */
  listarReglas(empresaId: string, evento: EventoDominio): Promise<ReglaDeNotificacion[]>;
  /** Usuarios activos de la empresa con ese rol (destinatarios de avisos). */
  listarUsuariosPorRol(empresaId: string, rol: Rol): Promise<Usuario[]>;
  /** Usuario vinculado a un empleado, si tiene cuenta. */
  obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string): Promise<Usuario | null>;
  /** true si el usuario aceptó la versión vigente de la política de datos. */
  tieneConsentimiento(usuarioId: string): Promise<boolean>;
  /**
   * Con `consultor` (el cliente de una transacción), la entrada se escribe dentro de esa
   * transacción: si el cambio se revierte, la auditoría también, y viceversa.
   */
  registrarAuditoria(entrada: EntradaAuditoria, consultor?: Consultor): Promise<void>;
}
