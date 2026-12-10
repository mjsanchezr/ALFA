// Capa de datos: escritura del registro de auditoría, que otros servicios del módulo usan en sus transacciones.
// Diagramas: componentes (33), empresas/datos (src > modules > empresas); clases (21), caja
//   «utility» auditoria.
import type { EntradaAuditoria } from '../contrato';
import type { Consultor } from '../../../shared/db/transaccion';

/**
 * Escribe un evento sensible en `registro_auditoria` (RF-EMR-06). La tabla solo
 * admite INSERT: los disparadores de la base rechazan UPDATE, DELETE y TRUNCATE (RNF-09).
 * Recibe un Consultor para poder auditar dentro de la misma transacción del cambio.
 *
 * Secuencia: paso común de 24 recorridos. Por ejemplo, [EMR-01.12] «Registrar la empresa» (POST
 *   /api/empresas), paso 12 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint). Diagrama de secuencia 11,
 *     mensaje 16.
 *   Antes:   EMR-01.11 backend/src/modules/empresas/datos/filas.ts:91 (aEmpresa)
 *   Después: EMR-01.13 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:216 (enviarEnlaceCuentaNueva)
 *   Es el paso [SOL-05.31] [SOL-06.13] [SOL-07.22] [SOL-08.16] [SOL-09.13] [SOL-10.30] [SOL-14.24]
 *     [NOT-01.12] [NOT-07.15] [NOT-08.15] [EMP-01.28] [EMP-06.34] [EMP-07.14] [EMR-01.12]
 *     [EMR-06.13] [EMR-07.19] [EMR-09.13] [USU-02.19] [USU-03.14] [USU-04.11] [ACC-01.08]
 *     [ACC-03.08] [ACC-04.07] [ACC-05.10]. Para seguir otro recorrido, busca su código con el
 *     número siguiente.
 * Diagramas: clases (21), caja «utility» auditoria, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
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
