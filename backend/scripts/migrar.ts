/**
 * Aplica en orden las migraciones SQL de backend/db/migrations que aún no
 * se han aplicado. Cada migración corre en su propia transacción.
 *
 * Uso: npm run db:migrate            (usa DATABASE_URL)
 *
 * Diagramas: componentes (33), scripts; clases (21), caja «utility» migrar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

/** Carpeta con los archivos .sql numerados (001_..., 002_...). */
export const CARPETA_MIGRACIONES = path.resolve(__dirname, '../db/migrations');

/**
 * Ubica la carpeta de migraciones tanto en desarrollo (src) como en el build compilado (dist).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/migrar.ts:43 (migrar)
 * Diagramas: clases (21), caja «utility» migrar, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), scripts.
 */
function carpetaMigraciones(): string {
  // En el build (dist/scripts) las migraciones quedan dos niveles arriba.
  const candidatos = [CARPETA_MIGRACIONES, path.resolve(__dirname, '../../db/migrations')];
  const encontrada = candidatos.find((c) => fs.existsSync(c));
  if (!encontrada) throw new Error('No se encontró la carpeta db/migrations');
  return encontrada;
}

/**
 * Aplica las migraciones pendientes y devuelve los nombres de las aplicadas.
 * El control de qué ya corrió está en la tabla `schema_migraciones`, así que es seguro
 * ejecutarla varias veces. Si una migración falla, se revierte y se lanza el error.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/migrar.ts:96 (al cargar el archivo)
 *   Después: backend/scripts/migrar.ts:24 (carpetaMigraciones)
 * Diagramas: clases (21), caja «utility» migrar, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), scripts.
 */
export async function migrar(connectionString: string, log = console.log): Promise<string[]> {
  const cliente = new Client({ connectionString });
  await cliente.connect();
  const aplicadas: string[] = [];
  try {
    await cliente.query(`
      CREATE TABLE IF NOT EXISTS schema_migraciones (
        nombre      VARCHAR(255) PRIMARY KEY,
        aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    const { rows } = await cliente.query<{ nombre: string }>(
      'SELECT nombre FROM schema_migraciones',
    );
    // Nombres ya registrados: esas migraciones se saltan.
    const yaAplicadas = new Set(rows.map((r) => r.nombre));

    const carpeta = carpetaMigraciones();
    const archivos = fs
      .readdirSync(carpeta)
      // Solo archivos con el formato NNN_nombre.sql, y en orden numérico (el nombre ordena).
      .filter((f) => /^\d{3}_.+\.sql$/.test(f))
      .sort();

    for (const archivo of archivos) {
      if (yaAplicadas.has(archivo)) continue;
      const sql = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      log(`→ aplicando ${archivo}`);
      // Cada migración y su registro en schema_migraciones van en una sola transacción: o ambas o ninguna.
      await cliente.query('BEGIN');
      try {
        await cliente.query(sql);
        await cliente.query('INSERT INTO schema_migraciones (nombre) VALUES ($1)', [archivo]);
        await cliente.query('COMMIT');
        aplicadas.push(archivo);
      } catch (err) {
        await cliente.query('ROLLBACK');
        throw new Error(`Falló la migración ${archivo}: ${(err as Error).message}`);
      }
    }
    log(
      aplicadas.length
        ? `✓ ${aplicadas.length} migración(es) aplicada(s)`
        : '✓ Base de datos al día',
    );
    return aplicadas;
  } finally {
    await cliente.end();
  }
}

// Solo se ejecuta al lanzar el archivo directamente (npm run db:migrate), no al importarlo desde las pruebas.
if (require.main === module) {
  const url = process.env.DATABASE_URL ?? 'postgres://alfa:alfa@localhost:5432/alfa';
  migrar(url).catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
