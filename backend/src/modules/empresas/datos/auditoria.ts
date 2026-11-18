// Capa de datos: escritura del registro de auditoría, que otros servicios del módulo usan en sus transacciones.
import type { EntradaAuditoria } from '../contrato';
import type { Consultor } from '../../../shared/db/transaccion';

/**
 * Escribe un evento sensible en `registro_auditoria` (RF-EMR-06). La tabla solo
 * admite INSERT: los disparadores de la base rechazan UPDATE, DELETE y TRUNCATE (RNF-09).
 * Recibe un Consultor para poder auditar dentro de la misma transacción del cambio.
 */
export async function registrarAuditoria(db: Consultor, entrada: EntradaAuditoria): Promise<void> {
  await db.query(
    `INSERT INTO registro_auditoria (empresa_id, usuario_id, accion, entidad, entidad_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      entrada.empresaId,
      entrada.usuarioId,
      entrada.accion,
      entrada.entidad,
      entrada.entidadId ?? null,
      entrada.detalle ?? null,
    ],
  );
}
