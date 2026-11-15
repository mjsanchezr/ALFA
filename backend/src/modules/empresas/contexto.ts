import type { Pool, PoolClient } from 'pg';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import { ErrorHttp } from '../../shared/http/errores';
import type { EnviadorCorreo } from './servicios/correo';

/** Lo que necesitan las rutas y servicios de CU-02 para funcionar. */
export interface ContextoEmpresas {
  db: Pool;
  env: Env;
  deps: Dependencias;
  correo: EnviadorCorreo;
}

/** Cualquier objeto que ejecute consultas: el pool o un cliente dentro de una transacción. */
export type Consultor = Pick<PoolClient, 'query'>;

/** Ejecuta `fn` dentro de una transacción; si lanza, se revierte todo. */
export async function enTransaccion<T>(db: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    await cliente.query('ROLLBACK');
    throw err;
  } finally {
    cliente.release();
  }
}

const MENSAJES_DUPLICADO: Record<string, string> = {
  empresa_rif_key: 'Ya existe una empresa con ese RIF',
  usuario_email_key: 'Ya existe un usuario con ese correo',
  usuario_empleado_id_key: 'El empleado ya tiene una cuenta de usuario',
};

/**
 * Convierte la violación de una restricción UNIQUE de PostgreSQL (23505) en un 409
 * con un mensaje comprensible. Cualquier otro error se relanza tal cual.
 */
export function traducirDuplicado(err: unknown): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    const mensaje = MENSAJES_DUPLICADO[pgErr.constraint ?? ''] ?? 'El registro ya existe';
    throw new ErrorHttp(409, 'DUPLICADO', mensaje);
  }
  throw err;
}
