// Suite de integración del esquema SQL: crea una base temporal, aplica las migraciones y prueba
// Qué prueba: backend/scripts/migrar.ts.
// restricciones (CHECK, UNIQUE, claves foráneas) con inserciones reales.
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { migrar } from '../scripts/migrar';

/**
 * Pruebas del modelo de datos contra PostgreSQL real.
 * Se ejecutan solo si existe DATABASE_URL (en CI siempre). Crean una base
 * temporal propia y la eliminan al terminar: no tocan tus datos.
 */
const URL_BASE = process.env.DATABASE_URL;
const describirConBd = URL_BASE ? describe : describe.skip;

describirConBd('modelo de datos (PostgreSQL)', () => {
  const nombreBd = `alfa_prueba_${Date.now()}`;
  let admin: Client;
  let bd: Client;
  let urlPrueba: string;

  beforeAll(async () => {
    admin = new Client({ connectionString: URL_BASE });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nombreBd}`);
    const url = new URL(URL_BASE!);
    url.pathname = `/${nombreBd}`;
    urlPrueba = url.toString();
    await migrar(urlPrueba, () => undefined);
    bd = new Client({ connectionString: urlPrueba });
    await bd.connect();
  }, 60_000);

  afterAll(async () => {
    await bd?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${nombreBd} WITH (FORCE)`);
    await admin?.end();
  });

  async function crearEmpresa(perfil: 'GRANDE' | 'PYME' = 'GRANDE') {
    const id = randomUUID();
    await bd.query(`INSERT INTO empresa (id, nombre, rif, perfil) VALUES ($1, $2, $3, $4)`, [
      id,
      `Empresa ${id.slice(0, 6)}`,
      `J-${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}-1`,
      perfil,
    ]);
    const tipo = randomUUID();
    await bd.query(
      `INSERT INTO tipo_anticipo (id, empresa_id, codigo, nombre, tope_porcentaje, causales_permitidas, soportes_requeridos)
       VALUES ($1, $2, 'PRESTACIONES', 'Prestaciones', 75, '{SALUD}', '{PLANILLA,PRESUPUESTO}')`,
      [tipo, id],
    );
    const empleado = randomUUID();
    await bd.query(
      `INSERT INTO empleado (id, empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
       VALUES ($1, $2, $3, 'Ana', 'Ventas', 'Analista', 400, '2023-01-01')`,
      [empleado, id, `V-${Math.floor(Math.random() * 1e8)}`],
    );
    return { id, tipo, empleado };
  }

  const insertarSolicitud = (
    empresa: string,
    empleado: string,
    tipo: string,
    extra: { estado?: string; aprobable?: string | null; motivo?: string | null } = {},
  ) =>
    bd.query(
      `INSERT INTO solicitud_anticipo (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable, estado, motivo_rechazo)
       VALUES ($1, $2, $3, 'SALUD', 900, $4, $5, $6) RETURNING id`,
      [
        empresa,
        empleado,
        tipo,
        extra.aprobable ?? null,
        extra.estado ?? 'BORRADOR',
        extra.motivo ?? null,
      ],
    );

  it('la migración es idempotente', async () => {
    expect(await migrar(urlPrueba, () => undefined)).toEqual([]);
  });

  it('crea las 12 tablas del diagrama ER (más las de las migraciones 002 y 003)', async () => {
    const { rows } = await bd.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name NOT IN ('schema_migraciones', 'soporte_contenido', 'comunicado', 'comunicado_lectura')`,
    );
    expect(rows).toHaveLength(12);
  });

  it('la migración 003 crea las tablas de las notificaciones de RRHH (Brief v1.1)', async () => {
    const { rows } = await bd.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN ('comunicado', 'comunicado_lectura')
        ORDER BY table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual(['comunicado', 'comunicado_lectura']);
  });

  describe('auditoría inmutable (RNF-09)', () => {
    it('permite insertar, pero no modificar, borrar ni truncar', async () => {
      const { rows } = await bd.query<{ id: string }>(
        `INSERT INTO registro_auditoria (accion, entidad) VALUES ('LOGIN', 'usuario') RETURNING id`,
      );
      await expect(
        bd.query(`UPDATE registro_auditoria SET accion = 'X' WHERE id = $1`, [rows[0].id]),
      ).rejects.toThrow(/inmutable/);
      await expect(
        bd.query(`DELETE FROM registro_auditoria WHERE id = $1`, [rows[0].id]),
      ).rejects.toThrow(/inmutable/);
      await expect(bd.query(`TRUNCATE registro_auditoria`)).rejects.toThrow(/inmutable/);
    });
  });

  describe('reglas de negocio garantizadas por la base', () => {
    it('RN-08: no se puede rechazar sin motivo', async () => {
      const e = await crearEmpresa();
      await expect(
        insertarSolicitud(e.id, e.empleado, e.tipo, { estado: 'RECHAZADA' }),
      ).rejects.toThrow(/solicitud_rechazo_con_motivo/);
      await expect(
        insertarSolicitud(e.id, e.empleado, e.tipo, {
          estado: 'RECHAZADA',
          motivo: 'Presupuesto ilegible',
        }),
      ).resolves.toBeDefined();
    });

    it('RN-04 / RNF-08: el monto aprobable nunca supera el solicitado', async () => {
      const e = await crearEmpresa();
      await expect(
        insertarSolicitud(e.id, e.empleado, e.tipo, { estado: 'EN_REVISION', aprobable: '900.01' }),
      ).rejects.toThrow(/solicitud_aprobable_no_supera_solicitado/);
      await expect(
        insertarSolicitud(e.id, e.empleado, e.tipo, { estado: 'EN_REVISION', aprobable: '750.00' }),
      ).resolves.toBeDefined();
    });

    it('RN-13: una solicitud no puede apuntar a un empleado de otra empresa', async () => {
      const a = await crearEmpresa();
      const b = await crearEmpresa('PYME');
      await expect(insertarSolicitud(a.id, b.empleado, a.tipo)).rejects.toThrow(/foreign key/);
    });

    it('la cédula es única dentro de la empresa, no entre empresas', async () => {
      const a = await crearEmpresa();
      const b = await crearEmpresa();
      const ins = (empresa: string) =>
        bd.query(
          `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
           VALUES ($1, 'V-99999999', 'X', 'Y', 'Z', 100, '2024-01-01')`,
          [empresa],
        );
      await ins(a.id);
      await expect(ins(b.id)).resolves.toBeDefined();
      await expect(ins(a.id)).rejects.toThrow(/duplicate key/);
    });

    it('solo el administrador de la plataforma existe sin empresa', async () => {
      await expect(
        bd.query(
          `INSERT INTO usuario (email, hash_clave, rol) VALUES ('sin-empresa@x.com', 'h', 'ADMIN_RRHH')`,
        ),
      ).rejects.toThrow(/usuario_empresa_segun_rol/);
      await expect(
        bd.query(
          `INSERT INTO usuario (email, hash_clave, rol) VALUES ('plataforma@x.com', 'h', 'ADMIN_PLATAFORMA')`,
        ),
      ).resolves.toBeDefined();
    });

    it('RF-SOL-03: soportes solo PDF, JPG o PNG de hasta 10 MB', async () => {
      const e = await crearEmpresa();
      const { rows } = await insertarSolicitud(e.id, e.empleado, e.tipo);
      const soporte = (mime: string, bytes: number) =>
        bd.query(
          `INSERT INTO soporte_documental (solicitud_id, tipo, nombre_archivo, tipo_mime, tamano_bytes, ruta_archivo, hash)
           VALUES ($1, 'PRESUPUESTO', 'p', $2, $3, 'r', repeat('a', 64))`,
          [rows[0].id, mime, bytes],
        );
      await expect(soporte('application/zip', 100)).rejects.toThrow(/check constraint/);
      await expect(soporte('application/pdf', 10 * 1024 * 1024 + 1)).rejects.toThrow(
        /check constraint/,
      );
      await expect(soporte('image/png', 10 * 1024 * 1024)).resolves.toBeDefined();
    });

    it('fecha_actualizacion se actualiza sola', async () => {
      const e = await crearEmpresa();
      const { rows } = await insertarSolicitud(e.id, e.empleado, e.tipo);
      const antes = await bd.query(
        `SELECT fecha_actualizacion FROM solicitud_anticipo WHERE id = $1`,
        [rows[0].id],
      );
      await new Promise((r) => setTimeout(r, 20));
      await bd.query(`UPDATE solicitud_anticipo SET causal = 'EDUCACION' WHERE id = $1`, [
        rows[0].id,
      ]);
      const despues = await bd.query(
        `SELECT fecha_actualizacion FROM solicitud_anticipo WHERE id = $1`,
        [rows[0].id],
      );
      expect(despues.rows[0].fecha_actualizacion.getTime()).toBeGreaterThan(
        antes.rows[0].fecha_actualizacion.getTime(),
      );
    });
  });
});
