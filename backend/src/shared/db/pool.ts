// Capa compartida de datos: un único pool de conexiones a PostgreSQL para todo el proceso.
// Diagramas: componentes (33), shared/db (src > shared) y Worker de correos (32); clases (21), caja
//   «utility» pool.
import { Pool } from 'pg';

/**
 * Guarda el único pool de conexiones a PostgreSQL del proceso; está vacío hasta que se pide por
 * primera vez.
 */
let pool: Pool | null = null;

/**
 * Pool único de conexiones a PostgreSQL.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
 *   Antes:   backend/src/worker-correos.ts:32 (iniciarWorkerCorreos)
 * Diagramas: clases (21), caja «utility» pool, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/db (src > shared) y Worker de correos (32).
 */
export function obtenerPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!pool) {
    // allowExitOnIdle: las conexiones ociosas no impiden que el proceso (o Jest) termine.
    pool = new Pool({ connectionString, max: 20, allowExitOnIdle: true });
  }
  return pool;
}

/**
 * Cierra todas las conexiones (cierre ordenado o limpieza al terminar las pruebas).
 *
 * Diagramas: clases (21), caja «utility» pool, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/db (src > shared) y Worker de correos (32).
 */
export async function cerrarPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
