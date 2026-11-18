// Capa compartida de datos: ayudante para agrupar varias consultas en una transacción atómica.
import type { Pool, PoolClient } from 'pg';

/** Cualquier objeto que ejecute consultas: el pool o un cliente dentro de una transacción. */
export type Consultor = Pick<PoolClient, 'query'>;

/** Ejecuta `fn` dentro de una transacción; si lanza, se revierte todo. */
export async function enTransaccion<T>(db: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  // Se toma una conexión dedicada: BEGIN y COMMIT deben ocurrir en la misma conexión.
  const cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    // Si el ROLLBACK mismo falla se ignora, para no ocultar el error original.
    await cliente.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    // Siempre se devuelve la conexión al pool, haya salido bien o mal.
    cliente.release();
  }
}
