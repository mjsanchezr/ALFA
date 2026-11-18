// Capa compartida de datos: un único pool de conexiones a PostgreSQL para todo el proceso.
import { Pool } from 'pg';

let pool: Pool | null = null;

/** Pool único de conexiones a PostgreSQL. */
export function obtenerPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!pool) {
    // allowExitOnIdle: las conexiones ociosas no impiden que el proceso (o Jest) termine.
    pool = new Pool({ connectionString, max: 20, allowExitOnIdle: true });
  }
  return pool;
}

/** Cierra todas las conexiones (cierre ordenado o limpieza al terminar las pruebas). */
export async function cerrarPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
