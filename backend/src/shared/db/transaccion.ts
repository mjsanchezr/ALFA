import type { Pool, PoolClient } from 'pg';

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
    await cliente.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    cliente.release();
  }
}
