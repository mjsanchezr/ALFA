// Capa de servicios/datos de CU-02: consultas SQL que sirven de contrato público a CU-01, CU-03 y CU-04.
import {
  VERSION_POLITICA_DATOS,
  type Empresa,
  type EventoDominio,
  type ReglaDeNotificacion,
  type Rol,
  type TipoDeAnticipo,
  type Usuario,
} from '@alfa/shared';
import type { Pool } from 'pg';
import { registrarAuditoria } from '../datos/auditoria';
import type { EntradaAuditoria, ServicioEmpresas } from '../contrato';
import type { Consultor } from '../../../shared/db/transaccion';
import { esUuid } from '../../../shared/http/ids';
import {
  aEmpresa,
  aRegla,
  aTipo,
  aUsuario,
  COLUMNAS_EMPRESA,
  COLUMNAS_TIPO,
  COLUMNAS_USUARIO,
  type FilaEmpresa,
  type FilaRegla,
  type FilaTipo,
  type FilaUsuario,
} from '../datos/filas';

/** Un id mal formado no existe: se responde vacío en vez de dejar que PostgreSQL falle. */
const sonUuids = (...ids: string[]) => ids.every(esUuid);

/**
 * Implementación real del contrato de CU-02 sobre PostgreSQL.
 * Es la que usan CU-01, CU-03 y CU-04 a través de `deps.empresas`.
 * Toda consulta con datos de empresa filtra por `empresaId` (RN-13).
 */
export class ServicioEmpresasPg implements ServicioEmpresas {
  constructor(private readonly db: Pool) {}

  /** Empresa por id; null si el id es inválido o no existe. */
  async obtenerEmpresa(empresaId: string): Promise<Empresa | null> {
    if (!sonUuids(empresaId)) return null;
    const { rows } = await this.db.query<FilaEmpresa>(
      `SELECT ${COLUMNAS_EMPRESA} FROM empresa WHERE id = $1`,
      [empresaId],
    );
    return rows[0] ? aEmpresa(rows[0]) : null;
  }

  /** Tipo de anticipo por id dentro de la empresa; el filtro `empresa_id` impide leer el de otra empresa (RN-13). */
  async obtenerTipoAnticipo(empresaId: string, tipoId: string): Promise<TipoDeAnticipo | null> {
    if (!sonUuids(empresaId, tipoId)) return null;
    const { rows } = await this.db.query<FilaTipo>(
      `SELECT ${COLUMNAS_TIPO} FROM tipo_anticipo WHERE id = $1 AND empresa_id = $2`,
      [tipoId, empresaId],
    );
    return rows[0] ? aTipo(rows[0]) : null;
  }

  /** Activos e inactivos, en el orden de `codigo` (igual que `listarTipos` de CU-02). */
  async listarTiposAnticipo(empresaId: string): Promise<TipoDeAnticipo[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaTipo>(
      `SELECT ${COLUMNAS_TIPO} FROM tipo_anticipo WHERE empresa_id = $1 ORDER BY codigo`,
      [empresaId],
    );
    return rows.map(aTipo);
  }

  /** Reglas de aviso de la empresa para un evento (a qué rol y por qué canal se notifica). */
  async listarReglas(empresaId: string, evento: EventoDominio): Promise<ReglaDeNotificacion[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaRegla>(
      `SELECT id, empresa_id, evento, rol_destinatario, canal FROM regla_notificacion
        WHERE empresa_id = $1 AND evento = $2 ORDER BY rol_destinatario, canal`,
      [empresaId, evento],
    );
    return rows.map(aRegla);
  }

  /** Solo usuarios activos: a un usuario desactivado no se le avisa. */
  async listarUsuariosPorRol(empresaId: string, rol: Rol): Promise<Usuario[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
        WHERE u.empresa_id = $1 AND u.rol = $2 AND u.activo ORDER BY u.email`,
      [empresaId, rol],
    );
    return rows.map(aUsuario);
  }

  /** Cuenta de usuario vinculada al empleado de esa empresa, o null si no tiene. */
  async obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string): Promise<Usuario | null> {
    if (!sonUuids(empresaId, empleadoId)) return null;
    const { rows } = await this.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
        WHERE u.empresa_id = $1 AND u.empleado_id = $2`,
      [empresaId, empleadoId],
    );
    return rows[0] ? aUsuario(rows[0]) : null;
  }

  /** true si aceptó la versión vigente de la política de datos (RF-EMR-05). */
  async tieneConsentimiento(usuarioId: string): Promise<boolean> {
    if (!sonUuids(usuarioId)) return false;
    const { rowCount } = await this.db.query(
      `SELECT 1 FROM consentimiento WHERE usuario_id = $1 AND version_politica = $2`,
      [usuarioId, VERSION_POLITICA_DATOS],
    );
    return (rowCount ?? 0) > 0;
  }

  /** Registra la auditoría; con `consultor` se une a la transacción de quien llama. */
  async registrarAuditoria(entrada: EntradaAuditoria, consultor?: Consultor): Promise<void> {
    await registrarAuditoria(consultor ?? this.db, entrada);
  }
}
