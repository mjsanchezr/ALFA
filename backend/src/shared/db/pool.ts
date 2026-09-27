import { Pool } from 'pg';

let pool: Pool | null = null;

/** Pool único de conexiones a PostgreSQL. */
export function obtenerPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!pool) {
    pool = new Pool({ connectionString, max: 20 });
  }
  return pool;
}

export async function cerrarPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
