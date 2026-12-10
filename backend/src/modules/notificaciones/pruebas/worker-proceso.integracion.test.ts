/**
 * Suite de integración del proceso worker real: comprueba que sobrevive a un corte de
 * conexión de su pool de PostgreSQL y sigue enviando correos.
 *
 * Qué prueba: backend/src/modules/notificaciones/contrato.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import type { Pool } from 'pg';
import { COLA_CORREOS, type TrabajoCorreo } from '../contrato';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

/**
 * El worker es un proceso de larga vida: si PostgreSQL corta una conexión ociosa de su pool
 * (reinicio, failover, un proxy), no debe morir. Esta prueba arranca el worker real
 * (`src/worker.ts`) contra una base temporal, corta la conexión de su pool y comprueba que
 * sigue vivo y procesando correos.
 */
const RAIZ_BACKEND = path.resolve(__dirname, '../../../..');

const ejecutar = promisify(execFile);

/** pg-boss es un módulo ESM que Jest no carga: el trabajo se encola desde un proceso aparte. */
const SCRIPT_ENCOLAR = `
import { PgBoss } from 'pg-boss';
const boss = new PgBoss(process.env.DATABASE_URL);
boss.on('error', () => {});
await boss.start();
await boss.send(process.env.COLA, JSON.parse(process.env.TRABAJO));
await boss.stop({ graceful: false, close: true });
`;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function hasta<T>(leer: () => Promise<T | undefined>, ms = 20_000): Promise<T> {
  const limite = Date.now() + ms;
  for (;;) {
    const valor = await leer();
    if (valor !== undefined) return valor;
    if (Date.now() > limite) throw new Error('Se agotó la espera de la condición');
    await esperar(100);
  }
}

describirConBd('CU-04: el worker sobrevive al corte de una conexión ociosa', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let url: string;
  let worker: ChildProcess | undefined;
  let empresaId: string;
  let usuarioId: string;
  let salida = '';

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    empresaId = await insertarEmpresa(pool);
    usuarioId = (await insertarUsuario(pool, 'ADMIN_RRHH', empresaId)).id;
  }, 60_000);

  afterAll(async () => {
    worker?.kill('SIGKILL');
    await bd?.cerrar();
  });

  async function encolarCorreo(): Promise<string> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO notificacion (empresa_id, usuario_id, evento, canal, titulo, mensaje)
       VALUES ($1, $2, 'solicitud_aprobada', 'CORREO', 'Solicitud aprobada', 'Tu anticipo fue aprobado.')
       RETURNING id`,
      [empresaId, usuarioId],
    );
    const trabajo: TrabajoCorreo = {
      notificacionId: rows[0].id,
      para: 'ana@empresa.demo',
      asunto: 'Solicitud aprobada',
      cuerpo: 'Tu anticipo fue aprobado.',
      evento: 'solicitud_aprobada',
    };
    await ejecutar(process.execPath, ['--input-type=module', '-e', SCRIPT_ENCOLAR], {
      cwd: RAIZ_BACKEND,
      env: {
        ...process.env,
        DATABASE_URL: url,
        COLA: COLA_CORREOS,
        TRABAJO: JSON.stringify(trabajo),
      },
    });
    return rows[0].id;
  }

  /** Con el SMTP inalcanzable, el primer intento fallido deja `intentos = 1`: el worker usó su pool. */
  const intentado = (id: string) =>
    hasta(async () => {
      const { rows } = await pool.query<{ intentos: number }>(
        `SELECT intentos FROM notificacion WHERE id = $1`,
        [id],
      );
      return rows[0].intentos >= 1 ? true : undefined;
    });

  it('no se cae al cortar la conexión de su pool y sigue procesando correos', async () => {
    url = (pool as unknown as { options: { connectionString: string } }).options.connectionString;
    worker = spawn(process.execPath, ['--import', 'tsx', 'src/worker.ts'], {
      cwd: RAIZ_BACKEND,
      env: {
        ...process.env,
        DATABASE_URL: url,
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: '1', // nadie escucha: el envío falla de inmediato
      },
    });
    worker.stdout?.on('data', (d) => (salida += d));
    worker.stderr?.on('data', (d) => (salida += d));
    const termino = new Promise<number | null>((resolver) =>
      worker!.once('exit', (codigo) => resolver(codigo)),
    );

    await hasta(async () => (salida.includes('escuchando la cola') ? true : undefined), 30_000);

    const primero = await encolarCorreo();
    await intentado(primero);

    // La conexión del pool del worker es la que ejecutó consultas sobre `notificacion`.
    const { rows } = await pool.query<{ pid: number }>(
      `SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid()
          AND state = 'idle' AND query ILIKE '%notificacion%'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const { pid } of rows) await pool.query('SELECT pg_terminate_backend($1)', [pid]);

    const murio = await Promise.race([termino.then(() => true), esperar(2_000).then(() => false)]);
    if (murio) {
      throw new Error(`El worker terminó al cortar la conexión ociosa: ${salida.slice(0, 600)}`);
    }

    // Sigue atendiendo: un segundo correo también llega a procesarse.
    await intentado(await encolarCorreo());
    expect(worker.exitCode).toBeNull();
    expect(salida).toContain('error en una conexión ociosa de la base');
  }, 90_000);
});
