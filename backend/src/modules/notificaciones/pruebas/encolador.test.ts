/**
 * Suite unitaria de `EncoladorPgBoss`: arranque diferido y compartido, opciones de la cola
 * (iguales a las del worker), reintento tras un arranque fallido y cierre ordenado. Usa un
 * pg-boss falso, sin base de datos.
 *
 * Qué prueba: shared/src/index.ts, backend/src/modules/notificaciones/index.ts,
 *   backend/src/modules/notificaciones/servicios/encolador-correos.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import type { Pool } from 'pg';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { COLA_CORREOS, type TrabajoCorreo } from '..';
import {
  EncoladorPgBoss,
  OPCIONES_COLA_CORREOS,
  type BossMinimo,
} from '../servicios/encolador-correos';

const trabajo: TrabajoCorreo = {
  notificacionId: '11111111-1111-4111-8111-111111111111',
  para: 'ana@empresa.demo',
  asunto: 'Tu solicitud fue aprobada',
  cuerpo: 'Tu solicitud fue aprobada.',
  evento: 'solicitud_aprobada',
};

/** pg-boss falso que anota lo que recibe; cada método puede configurarse para fallar. */
function crearBossFalso() {
  const llamadas: string[] = [];
  const enviados: { cola: string; datos: object }[] = [];
  const colas: { nombre: string; opciones: unknown }[] = [];
  const falso = {
    fallarEnStart: 0,
    fallarEnCrearCola: 0,
    idDeEnvio: 'trabajo-1' as string | null,
    llamadas,
    enviados,
    colas,
    async start() {
      llamadas.push('start');
      if (falso.fallarEnStart-- > 0) throw new Error('sin conexión');
    },
    async createQueue(nombre: string, opciones: unknown) {
      llamadas.push('createQueue');
      if (falso.fallarEnCrearCola-- > 0) throw new Error('no se pudo crear la cola');
      colas.push({ nombre, opciones });
    },
    async send(cola: string, datos: object) {
      llamadas.push('send');
      enviados.push({ cola, datos });
      return falso.idDeEnvio;
    },
    async stop() {
      llamadas.push('stop');
    },
    on() {
      llamadas.push('on');
      return falso;
    },
  };
  return falso satisfies BossMinimo & Record<string, unknown>;
}

// El pool no se usa porque la fábrica falsa reemplaza a pg-boss.
const sinPool = {} as Pool;

describe('CU-04 EncoladorPgBoss', () => {
  it('las opciones de la cola son las del worker: 3 reintentos, 30 s, retroceso exponencial', () => {
    expect(OPCIONES_COLA_CORREOS).toEqual({
      retryLimit: MAX_REINTENTOS_CORREO,
      retryDelay: 30,
      retryBackoff: true,
    });
    expect(MAX_REINTENTOS_CORREO).toBe(3);
  });

  it('arranca una sola vez, asegura la cola con sus opciones y envía el trabajo', async () => {
    const boss = crearBossFalso();
    const fabrica = jest.fn(async () => boss);
    const encolador = new EncoladorPgBoss(sinPool, fabrica);

    await encolador.encolar(trabajo);
    await encolador.encolar({ ...trabajo, para: 'luis@empresa.demo' });

    expect(fabrica).toHaveBeenCalledTimes(1);
    expect(boss.llamadas.filter((l) => l === 'start')).toHaveLength(1);
    expect(boss.colas).toEqual([{ nombre: COLA_CORREOS, opciones: OPCIONES_COLA_CORREOS }]);
    expect(boss.enviados).toEqual([
      { cola: 'correos', datos: trabajo },
      { cola: 'correos', datos: { ...trabajo, para: 'luis@empresa.demo' } },
    ]);
  });

  it('no arranca nada hasta el primer encolado (arranque diferido)', () => {
    const fabrica = jest.fn(async () => crearBossFalso());
    new EncoladorPgBoss(sinPool, fabrica);
    expect(fabrica).not.toHaveBeenCalled();
  });

  it('encolados simultáneos comparten el mismo arranque', async () => {
    const boss = crearBossFalso();
    const fabrica = jest.fn(async () => boss);
    const encolador = new EncoladorPgBoss(sinPool, fabrica);
    await Promise.all([
      encolador.encolar(trabajo),
      encolador.encolar(trabajo),
      encolador.encolar(trabajo),
    ]);
    expect(fabrica).toHaveBeenCalledTimes(1);
    expect(boss.enviados).toHaveLength(3);
  });

  it('si el arranque falla rechaza, y el siguiente encolado lo reintenta', async () => {
    const malo = crearBossFalso();
    malo.fallarEnStart = 1;
    const bueno = crearBossFalso();
    const fabrica = jest.fn().mockResolvedValueOnce(malo).mockResolvedValueOnce(bueno);
    const encolador = new EncoladorPgBoss(sinPool, fabrica);

    await expect(encolador.encolar(trabajo)).rejects.toThrow('sin conexión');
    expect(malo.llamadas).toContain('stop');
    expect(malo.enviados).toHaveLength(0);

    await encolador.encolar(trabajo);
    expect(fabrica).toHaveBeenCalledTimes(2);
    expect(bueno.enviados).toHaveLength(1);
  });

  it('si falla crear la cola tampoco queda arrancado a medias', async () => {
    const boss = crearBossFalso();
    boss.fallarEnCrearCola = 1;
    const encolador = new EncoladorPgBoss(sinPool, async () => boss);
    await expect(encolador.encolar(trabajo)).rejects.toThrow('no se pudo crear la cola');
    await encolador.encolar(trabajo);
    expect(boss.enviados).toHaveLength(1);
  });

  it('si la fábrica misma falla (p. ej. no carga pg-boss) el error llega a quien encola', async () => {
    const fabrica = jest
      .fn()
      .mockRejectedValueOnce(new Error('no cargó'))
      .mockResolvedValue(crearBossFalso());
    const encolador = new EncoladorPgBoss(sinPool, fabrica);
    await expect(encolador.encolar(trabajo)).rejects.toThrow('no cargó');
    await expect(encolador.encolar(trabajo)).resolves.toBeUndefined();
  });

  it('un envío que pg-boss descarta (sin id) cuenta como fallo', async () => {
    const boss = crearBossFalso();
    boss.idDeEnvio = null;
    const encolador = new EncoladorPgBoss(sinPool, async () => boss);
    await expect(encolador.encolar(trabajo)).rejects.toThrow(/no aceptó/);
  });

  it('cerrar detiene pg-boss y permite volver a arrancar; sin arranque no hace nada', async () => {
    const boss = crearBossFalso();
    const fabrica = jest.fn(async () => boss);
    const encolador = new EncoladorPgBoss(sinPool, fabrica);

    await encolador.cerrar();
    expect(boss.llamadas).not.toContain('stop');

    await encolador.encolar(trabajo);
    await encolador.cerrar();
    expect(boss.llamadas).toContain('stop');

    await encolador.encolar(trabajo);
    expect(fabrica).toHaveBeenCalledTimes(2);
  });
});
