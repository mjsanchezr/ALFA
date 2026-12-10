/**
 * Capa de datos: consultas SQL que calculan en vivo cuánto dinero ha pagado y comprometido un
 * empleado, y el bloqueo que evita que dos operaciones simultáneas gasten el mismo saldo.
 * Las usan ServicioGestionSolicitudes y ServicioSolicitudesPg.
 *
 * Diagramas: componentes (33), solicitudes/datos (src > modules > solicitudes); clases (21), cajas
 *   MontosCentimos, «utility» consultas.
 */

import { ESTADOS_QUE_COMPROMETEN } from '@alfa/shared';
import type { Consultor } from '../../../shared/db/transaccion';
import { aCentimos, type Centimos } from '../dominio/montos';

/**
 * Igual que MontosDeEmpleado del contrato, pero en céntimos enteros para poder operar sin decimales.
 *
 * Diagramas: clases (21), caja MontosCentimos, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)».
 */
export interface MontosCentimos {
  pagado: Centimos;
  comprometido: Centimos;
}

/**
 * Lo pagado y lo comprometido de un empleado en un tipo de anticipo (RN-03),
 * calculado siempre en vivo desde las solicitudes. `excluir` deja fuera una
 * solicitud (la que se está aprobando, para no contarla dos veces).
 *
 * Secuencia: [SOL-01.25] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 25 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
 *     mensaje 23; 05, mensaje 35.
 *   Antes:   SOL-01.24 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188 (recalcular)
 *   Después: SOL-01.26 backend/src/modules/solicitudes/dominio/montos.ts:44 (aCentimos)
 *   También es [SOL-02.19] «Cambiar el monto del borrador»; [SOL-05.33] «Enviar la solicitud»;
 *     [SOL-07.28] «Aprobar o rechazar la solicitud»; [EMP-06.17] «Guardar los cambios del
 *     empleado».
 * Diagramas: clases (21), caja «utility» consultas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
export async function montosDeEmpleado(
  db: Consultor,
  empresaId: string,
  empleadoId: string,
  tipoId: string,
  excluir?: string,
): Promise<MontosCentimos> {
  // Una sola fila: suma del monto aprobable ya pagado y del que está en estados que comprometen saldo.
  // Siempre se filtra por empresa (aislamiento multiempresa) y, opcionalmente, se excluye una solicitud.
  const { rows } = await db.query<{ pagado: string; comprometido: string }>(
    `SELECT coalesce(sum(monto_aprobable) FILTER (WHERE estado = 'PAGADA'), 0)::text AS pagado,
            coalesce(sum(monto_aprobable) FILTER (WHERE estado = ANY ($4::estado_solicitud[])), 0)::text
              AS comprometido
       FROM solicitud_anticipo
      WHERE empresa_id = $1 AND empleado_id = $2 AND tipo_id = $3
        AND ($5::uuid IS NULL OR id <> $5::uuid)`,
    [empresaId, empleadoId, tipoId, [...ESTADOS_QUE_COMPROMETEN], excluir ?? null],
  );
  return { pagado: aCentimos(rows[0].pagado), comprometido: aCentimos(rows[0].comprometido) };
}

/**
 * Serializa las operaciones que mueven el saldo de un empleado en un tipo:
 * dos envíos o aprobaciones simultáneas no pueden comprometer el mismo disponible.
 * El bloqueo se libera solo al terminar la transacción.
 *
 * Secuencia: [SOL-05.32] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   32 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
 *     mensaje 35.
 *   Antes:   SOL-05.31 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 *   Después: SOL-05.33 backend/src/modules/solicitudes/datos/consultas.ts:41 (montosDeEmpleado)
 *   También es [SOL-07.27] «Aprobar o rechazar la solicitud».
 * Diagramas: clases (21), caja «utility» consultas, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
export async function bloquearSaldo(db: Consultor, empleadoId: string, tipoId: string) {
  // Candado de aviso de PostgreSQL con una clave derivada de empleado y tipo: quien llegue segundo espera.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    `saldo:${empleadoId}:${tipoId}`,
  ]);
}
