/**
 * Aplica en orden las migraciones SQL de backend/db/migrations que aún no
 * se han aplicado. Cada migración corre en su propia transacción.
 *
 * Uso: npm run db:migrate            (usa DATABASE_URL)
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

export const CARPETA_MIGRACIONES = path.resolve(__dirname, '../db/migrations');

function carpetaMigraciones(): string {
  // En el build (dist/scripts) las migraciones quedan dos niveles arriba.
  const candidatos = [CARPETA_MIGRACIONES, path.resolve(__dirname, '../../db/migrations')];
  const encontrada = candidatos.find((c) => fs.existsSync(c));
  if (!encontrada) throw new Error('No se encontró la carpeta db/migrations');
  return encontrada;
}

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
    const yaAplicadas = new Set(rows.map((r) => r.nombre));

    const carpeta = carpetaMigraciones();
    const archivos = fs
      .readdirSync(carpeta)
      .filter((f) => /^\d{3}_.+\.sql$/.test(f))
      .sort();

    for (const archivo of archivos) {
      if (yaAplicadas.has(archivo)) continue;
      const sql = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      log(`→ aplicando ${archivo}`);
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

if (require.main === module) {
  const url = process.env.DATABASE_URL ?? 'postgres://alfa:alfa@localhost:5432/alfa';
  migrar(url).catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
