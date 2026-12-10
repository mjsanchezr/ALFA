/**
 * Suite unitaria de `procesarCorreo` (reintentos del worker): usa una base y un envío falsos
 * para comprobar la secuencia exacta de consultas SQL y cuándo se relanza el error o se
 * marca FALLIDO. La versión contra PostgreSQL real está en `correos-bd.integracion.test.ts`.
 *
 * Qué prueba: backend/src/modules/notificaciones/contrato.ts,
 *   backend/src/modules/notificaciones/servicios/procesador-correos.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import type { TrabajoCorreo } from '../contrato';
import { procesarCorreo } from '../servicios/procesador-correos';

/** Prueba la secuencia exacta de consultas y de lanzar o no el error, con db y envío falsos. */
const ID = '3f1c2a52-8d2b-4a8e-9a43-0d6b6c9b1f11';
const TRABAJO: TrabajoCorreo = {
  notificacionId: ID,
  para: 'ana@empresa.demo',
  asunto: 'Tu solicitud fue aprobada',
  cuerpo: 'Hola Ana, tu anticipo fue aprobado.',
  evento: 'solicitud_aprobada',
};

/** Base falsa: anota cada consulta (SQL y parámetros) y responde la lectura con el estado indicado (null = fila inexistente). */
function bdFalsa(estado: string | null = 'PENDIENTE') {
  const consultas: { sql: string; params: unknown[] }[] = [];
  return {
    consultas,
    db: {
      query: jest.fn(async (sql: string, params: unknown[] = []) => {
        consultas.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
        const esLectura = sql.trimStart().startsWith('SELECT');
        return { rows: esLectura && estado ? [{ estado_envio: estado }] : [] };
      }),
    } as never,
  };
}

/** Envío falso que lanza "SMTP caído" las primeras `veces` llamadas y luego funciona. */
const fallar = (veces: number) => {
  let n = 0;
  return jest.fn(async () => {
    if (n++ < veces) throw new Error('SMTP caído');
  });
};

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('procesarCorreo', () => {
  it('éxito en el primer intento: marca ENVIADO con intentos = 0', async () => {
    const { db, consultas } = bdFalsa();
    const enviar = jest.fn(async () => undefined);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 0 }, { enviar, db })).resolves.toBe(
      undefined,
    );

    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith({
      para: TRABAJO.para,
      asunto: TRABAJO.asunto,
      cuerpo: TRABAJO.cuerpo,
    });
    expect(consultas).toHaveLength(2);
    expect(consultas[0].sql).toContain('SELECT estado_envio FROM notificacion');
    expect(consultas[0].sql).toContain(`canal = 'CORREO'`);
    expect(consultas[0].params).toEqual([ID]);
    expect(consultas[1].sql).toContain(`estado_envio = 'ENVIADO'`);
    expect(consultas[1].sql).toContain('fecha_envio = now()');
    expect(consultas[1].sql).toContain(`canal = 'CORREO'`);
    expect(consultas[1].params).toEqual([ID, 0]);
  });

  it.each([0, 1, 2])(
    'fallo con retryCount %i: guarda intentos = retryCount + 1, sigue PENDIENTE y relanza',
    async (retryCount) => {
      const { db, consultas } = bdFalsa();
      const error = new Error('SMTP caído');
      const enviar = jest.fn(async () => {
        throw error;
      });

      await expect(procesarCorreo({ data: TRABAJO, retryCount }, { enviar, db })).rejects.toBe(
        error,
      );

      expect(consultas).toHaveLength(2);
      expect(consultas[1].sql).toContain('SET intentos = LEAST($2::int, 3)');
      expect(consultas[1].sql).not.toContain('FALLIDO');
      expect(consultas[1].sql).not.toContain('ENVIADO');
      expect(consultas[1].params).toEqual([ID, retryCount + 1]);
    },
  );

  it('fallo con retryCount 3: marca FALLIDO con intentos = 3 y no relanza', async () => {
    const { db, consultas } = bdFalsa();
    const enviar = fallar(99);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 3 }, { enviar, db })).resolves.toBe(
      undefined,
    );

    expect(consultas).toHaveLength(2);
    expect(consultas[1].sql).toContain(`estado_envio = 'FALLIDO'`);
    expect(consultas[1].sql).toContain(`canal = 'CORREO'`);
    expect(consultas[1].params).toEqual([ID, 3]);
  });

  it('un retryCount mayor al máximo (trabajo reclamado tras expirar) también queda FALLIDO', async () => {
    const { db, consultas } = bdFalsa();
    await procesarCorreo({ data: TRABAJO, retryCount: 5 }, { enviar: fallar(99), db });
    expect(consultas[1].sql).toContain(`estado_envio = 'FALLIDO'`);
    expect(consultas[1].params).toEqual([ID, 3]);
  });

  it('éxito tras dos fallos: ENVIADO con intentos = 2', async () => {
    const { db, consultas } = bdFalsa();
    const enviar = fallar(2);

    await expect(
      procesarCorreo({ data: TRABAJO, retryCount: 0 }, { enviar, db }),
    ).rejects.toThrow();
    await expect(
      procesarCorreo({ data: TRABAJO, retryCount: 1 }, { enviar, db }),
    ).rejects.toThrow();
    await expect(procesarCorreo({ data: TRABAJO, retryCount: 2 }, { enviar, db })).resolves.toBe(
      undefined,
    );

    const escrituras = consultas.filter((c) => c.sql.startsWith('UPDATE'));
    expect(escrituras.map((c) => c.params)).toEqual([
      [ID, 1],
      [ID, 2],
      [ID, 2],
    ]);
    expect(escrituras[2].sql).toContain(`estado_envio = 'ENVIADO'`);
  });

  it('secuencia completa de cuatro intentos fallidos: tres relanzamientos y un FALLIDO', async () => {
    const { db, consultas } = bdFalsa();
    const enviar = fallar(99);
    const resultados: string[] = [];
    for (const retryCount of [0, 1, 2, 3]) {
      try {
        await procesarCorreo({ data: TRABAJO, retryCount }, { enviar, db });
        resultados.push('termina');
      } catch {
        resultados.push('relanza');
      }
    }
    expect(resultados).toEqual(['relanza', 'relanza', 'relanza', 'termina']);
    expect(enviar).toHaveBeenCalledTimes(4);
    expect(consultas.filter((c) => c.sql.includes('FALLIDO'))).toHaveLength(1);
  });

  it('respeta un maxReintentos distinto del predeterminado', async () => {
    const { db, consultas } = bdFalsa();
    await expect(
      procesarCorreo(
        { data: TRABAJO, retryCount: 1 },
        { enviar: fallar(99), db, maxReintentos: 1 },
      ),
    ).resolves.toBe(undefined);
    expect(consultas[1].sql).toContain('FALLIDO');
  });

  it('reentrega de una notificación ya ENVIADO: no vuelve a enviar ni escribe', async () => {
    const { db, consultas } = bdFalsa('ENVIADO');
    const enviar = jest.fn(async () => undefined);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 1 }, { enviar, db })).resolves.toBe(
      undefined,
    );

    expect(enviar).not.toHaveBeenCalled();
    expect(consultas).toHaveLength(1);
  });

  it('fila inexistente: advierte, no envía y no lanza', async () => {
    const { db, consultas } = bdFalsa(null);
    const enviar = jest.fn(async () => undefined);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 0 }, { enviar, db })).resolves.toBe(
      undefined,
    );

    expect(enviar).not.toHaveBeenCalled();
    expect(consultas).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('error de base de datos al consultar: se propaga y no se envía', async () => {
    const error = new Error('conexión perdida');
    const db = { query: jest.fn().mockRejectedValue(error) } as never;
    const enviar = jest.fn(async () => undefined);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 0 }, { enviar, db })).rejects.toBe(
      error,
    );
    expect(enviar).not.toHaveBeenCalled();
  });

  it('error de base de datos al marcar ENVIADO: se propaga (no se confunde con un fallo de SMTP)', async () => {
    const error = new Error('conexión perdida');
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ estado_envio: 'PENDIENTE' }] })
        .mockRejectedValueOnce(error),
    } as never;
    const enviar = jest.fn(async () => undefined);

    await expect(procesarCorreo({ data: TRABAJO, retryCount: 3 }, { enviar, db })).rejects.toBe(
      error,
    );
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('error de base de datos al registrar un fallo: se propaga', async () => {
    const error = new Error('conexión perdida');
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ estado_envio: 'PENDIENTE' }] })
        .mockRejectedValueOnce(error),
    } as never;

    await expect(
      procesarCorreo({ data: TRABAJO, retryCount: 3 }, { enviar: fallar(99), db }),
    ).rejects.toBe(error);
  });
});
