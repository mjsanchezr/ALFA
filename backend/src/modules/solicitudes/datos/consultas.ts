import { ESTADOS_QUE_COMPROMETEN } from '@alfa/shared';
import type { Consultor } from '../../../shared/db/transaccion';
import { aCentimos, type Centimos } from '../dominio/montos';

export interface MontosCentimos {
  pagado: Centimos;
  comprometido: Centimos;
}

/**
 * Lo pagado y lo comprometido de un empleado en un tipo de anticipo (RN-03),
 * calculado siempre en vivo desde las solicitudes. `excluir` deja fuera una
 * solicitud (la que se está aprobando, para no contarla dos veces).
 */
export async function montosDeEmpleado(
  db: Consultor,
  empresaId: string,
  empleadoId: string,
  tipoId: string,
  excluir?: string,
): Promise<MontosCentimos> {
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
 */
export async function bloquearSaldo(db: Consultor, empleadoId: string, tipoId: string) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    `saldo:${empleadoId}:${tipoId}`,
  ]);
}
