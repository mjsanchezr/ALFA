/**
 * Suite de integración del worker de correos (`procesarCorreo`) contra PostgreSQL real:
 * verifica estado de envío, contador de intentos, restricción CHECK (0..3) y que solo se
 * toquen filas del canal CORREO. Complementa a `correos.test.ts`, que usa una base falsa.
 *
 * Qué prueba: backend/src/modules/notificaciones/contrato.ts,
 *   backend/src/modules/notificaciones/servicios/procesador-correos.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { TrabajoCorreo } from '../contrato';
import { procesarCorreo } from '../servicios/procesador-correos';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

/** Columnas de `notificacion` que miran las pruebas tras procesar un correo. */
interface Fila {
  estado_envio: string;
  intentos: number;
  tiene_fecha_envio: boolean;
  leida: boolean;
  titulo: string;
}

describirConBd('CU-04: worker de correos contra PostgreSQL', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let empresaId: string;
  let usuarioId: string;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    empresaId = await insertarEmpresa(pool);
    usuarioId = (await insertarUsuario(pool, 'ADMIN_RRHH', empresaId)).id;
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  /** Crea una fila de `notificacion` pendiente en el canal indicado y devuelve su id. */
  async function insertarAviso(canal: 'CORREO' | 'APP', titulo = 'Solicitud aprobada') {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO notificacion (empresa_id, usuario_id, evento, canal, titulo, mensaje)
       VALUES ($1, $2, 'solicitud_aprobada', $3, $4, 'Tu anticipo fue aprobado.') RETURNING id`,
      [empresaId, usuarioId, canal, titulo],
    );
    return rows[0].id;
  }

  /** Lee el estado actual de un aviso; `tiene_fecha_envio` indica si ya se registró el envío. */
  async function leer(id: string): Promise<Fila> {
    const { rows } = await pool.query<Fila>(
      `SELECT estado_envio, intentos, fecha_envio IS NOT NULL AS tiene_fecha_envio, leida, titulo
         FROM notificacion WHERE id = $1`,
      [id],
    );
    return rows[0];
  }

  /** Trabajo de cola con datos fijos para la notificación indicada. */
  const trabajoDe = (notificacionId: string): TrabajoCorreo => ({
    notificacionId,
    para: 'ana@empresa.demo',
    asunto: 'Solicitud aprobada',
    cuerpo: 'Tu anticipo fue aprobado.',
    evento: 'solicitud_aprobada',
  });

  /** Transporte SMTP falso: falla las primeras `fallos` veces y después anota los destinatarios. */
  function transporte(fallos: number) {
    const enviados: string[] = [];
    let n = 0;
    return {
      enviados,
      enviar: async (c: { para: string }) => {
        if (n++ < fallos) throw new Error('SMTP caído');
        enviados.push(c.para);
      },
    };
  }

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('éxito inmediato: ENVIADO, fecha_envio llena e intentos 0', async () => {
    const id = await insertarAviso('CORREO');
    const t = transporte(0);

    await procesarCorreo({ data: trabajoDe(id), retryCount: 0 }, { enviar: t.enviar, db: pool });

    expect(t.enviados).toEqual(['ana@empresa.demo']);
    expect(await leer(id)).toMatchObject({
      estado_envio: 'ENVIADO',
      intentos: 0,
      tiene_fecha_envio: true,
    });
  });

  it('los tres primeros fallos dejan PENDIENTE con intentos 1, 2 y 3 y relanzan; sin fecha_envio', async () => {
    const id = await insertarAviso('CORREO');
    const t = transporte(99);

    for (const retryCount of [0, 1, 2]) {
      await expect(
        procesarCorreo({ data: trabajoDe(id), retryCount }, { enviar: t.enviar, db: pool }),
      ).rejects.toThrow('SMTP caído');
      expect(await leer(id)).toMatchObject({
        estado_envio: 'PENDIENTE',
        intentos: retryCount + 1,
        tiene_fecha_envio: false,
      });
    }
  });

  it('el cuarto intento fallido deja FALLIDO con intentos 3 sin violar el CHECK ni relanzar', async () => {
    const id = await insertarAviso('CORREO');
    const t = transporte(99);
    for (const retryCount of [0, 1, 2]) {
      await procesarCorreo(
        { data: trabajoDe(id), retryCount },
        { enviar: t.enviar, db: pool },
      ).catch(() => undefined);
    }

    await expect(
      procesarCorreo({ data: trabajoDe(id), retryCount: 3 }, { enviar: t.enviar, db: pool }),
    ).resolves.toBe(undefined);

    expect(await leer(id)).toMatchObject({
      estado_envio: 'FALLIDO',
      intentos: 3,
      tiene_fecha_envio: false,
    });
  });

  it('un retryCount fuera de rango no viola el CHECK de intentos', async () => {
    const id = await insertarAviso('CORREO');
    await procesarCorreo(
      { data: trabajoDe(id), retryCount: 7 },
      { enviar: transporte(0).enviar, db: pool },
    );
    expect(await leer(id)).toMatchObject({ estado_envio: 'ENVIADO', intentos: 3 });
  });

  it('éxito tras dos fallos: ENVIADO con intentos 2 y fecha_envio', async () => {
    const id = await insertarAviso('CORREO');
    const t = transporte(2);

    await expect(
      procesarCorreo({ data: trabajoDe(id), retryCount: 0 }, { enviar: t.enviar, db: pool }),
    ).rejects.toThrow();
    await expect(
      procesarCorreo({ data: trabajoDe(id), retryCount: 1 }, { enviar: t.enviar, db: pool }),
    ).rejects.toThrow();
    await procesarCorreo({ data: trabajoDe(id), retryCount: 2 }, { enviar: t.enviar, db: pool });

    expect(t.enviados).toHaveLength(1);
    expect(await leer(id)).toMatchObject({
      estado_envio: 'ENVIADO',
      intentos: 2,
      tiene_fecha_envio: true,
    });
  });

  it('reentrega de un correo ya ENVIADO: no se envía de nuevo ni cambia la fila', async () => {
    const id = await insertarAviso('CORREO');
    const primero = transporte(0);
    await procesarCorreo(
      { data: trabajoDe(id), retryCount: 0 },
      { enviar: primero.enviar, db: pool },
    );
    const antes = await pool.query(`SELECT fecha_envio FROM notificacion WHERE id = $1`, [id]);

    const segundo = transporte(0);
    await procesarCorreo(
      { data: trabajoDe(id), retryCount: 1 },
      { enviar: segundo.enviar, db: pool },
    );

    expect(segundo.enviados).toEqual([]);
    const despues = await pool.query(
      `SELECT fecha_envio, intentos FROM notificacion WHERE id = $1`,
      [id],
    );
    expect(despues.rows[0].fecha_envio).toEqual(antes.rows[0].fecha_envio);
    expect(despues.rows[0].intentos).toBe(0);
  });

  it('fila inexistente: no envía y no lanza', async () => {
    const t = transporte(0);
    await expect(
      procesarCorreo(
        { data: trabajoDe(randomUUID()), retryCount: 0 },
        { enviar: t.enviar, db: pool },
      ),
    ).resolves.toBe(undefined);
    expect(t.enviados).toEqual([]);
  });

  it('el aviso APP hermano no se toca, sea cual sea el resultado, y solo cambia la fila indicada', async () => {
    const correo = await insertarAviso('CORREO');
    const app = await insertarAviso('APP');
    const otroCorreo = await insertarAviso('CORREO', 'Otro aviso');
    const appAntes = await leer(app);
    const otroAntes = await leer(otroCorreo);

    const t = transporte(99);
    for (const retryCount of [0, 1, 2]) {
      await procesarCorreo(
        { data: trabajoDe(correo), retryCount },
        { enviar: t.enviar, db: pool },
      ).catch(() => undefined);
    }
    await procesarCorreo(
      { data: trabajoDe(correo), retryCount: 3 },
      { enviar: t.enviar, db: pool },
    );
    expect((await leer(correo)).estado_envio).toBe('FALLIDO');

    expect(await leer(app)).toEqual(appAntes);
    expect(await leer(otroCorreo)).toEqual(otroAntes);
  });

  it('un trabajo cuyo id es el de una fila APP no la modifica (solo canal CORREO)', async () => {
    const app = await insertarAviso('APP');
    const antes = await leer(app);
    const t = transporte(0);

    await procesarCorreo({ data: trabajoDe(app), retryCount: 0 }, { enviar: t.enviar, db: pool });

    expect(t.enviados).toEqual([]);
    expect(await leer(app)).toEqual(antes);
  });
});
