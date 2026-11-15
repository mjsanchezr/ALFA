import type { Pool } from 'pg';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { COLA_CORREOS, type TrabajoCorreo } from '../contrato';

/** Quien deja un correo en la cola para que el worker lo envíe (RF-NOT-06). */
export interface EncoladorCorreos {
  encolar(trabajo: TrabajoCorreo): Promise<void>;
}

/**
 * Opciones de la cola `correos`. Son las mismas que declara el worker
 * (`backend/src/worker.ts`): pg-boss exige que coincidan al crear la cola.
 */
export const OPCIONES_COLA_CORREOS = {
  retryLimit: MAX_REINTENTOS_CORREO,
  retryDelay: 30,
  retryBackoff: true,
} as const;

/** Lo mínimo que se usa de una instancia de pg-boss (permite probar con un doble). */
export interface BossMinimo {
  start(): Promise<unknown>;
  createQueue(nombre: string, opciones: typeof OPCIONES_COLA_CORREOS): Promise<unknown>;
  send(nombre: string, datos: object): Promise<string | null>;
  stop(opciones?: { graceful?: boolean; close?: boolean }): Promise<unknown>;
  on(evento: 'error', manejador: (err: Error) => void): unknown;
}

export type FabricaBoss = () => Promise<BossMinimo>;

/**
 * Fábrica de producción. pg-boss 12 es solo ESM, así que se carga con `import()` dentro
 * de la función (no en el nivel superior) para que Jest pueda importar este archivo.
 *
 * El API solo produce trabajos: reutiliza el pool de la aplicación, no arranca el
 * supervisor ni el programador, y deja el mantenimiento de la cola al worker.
 */
function fabricaPgBoss(pool: Pool): FabricaBoss {
  return async () => {
    const { PgBoss } = await import('pg-boss');
    return new PgBoss({
      db: { executeSql: (texto, valores) => pool.query(texto, valores as unknown[]) },
      supervise: false,
      schedule: false,
    });
  };
}

/**
 * Encola los correos en la cola `correos` de pg-boss. El arranque es diferido
 * (ocurre en el primer `encolar`) y se comparte entre llamadas concurrentes; si falla,
 * el siguiente `encolar` lo reintenta.
 */
export class EncoladorPgBoss implements EncoladorCorreos {
  private arranque: Promise<BossMinimo> | null = null;
  private readonly fabrica: FabricaBoss;

  constructor(pool: Pool, fabrica?: FabricaBoss) {
    this.fabrica = fabrica ?? fabricaPgBoss(pool);
  }

  private async arrancar(): Promise<BossMinimo> {
    const boss = await this.fabrica();
    boss.on('error', (err) => {
      if (process.env.NODE_ENV !== 'test') console.error('[notificaciones] error de pg-boss', err);
    });
    try {
      await boss.start();
      await boss.createQueue(COLA_CORREOS, OPCIONES_COLA_CORREOS);
    } catch (err) {
      await boss.stop({ graceful: false }).catch(() => undefined);
      throw err;
    }
    return boss;
  }

  private obtenerBoss(): Promise<BossMinimo> {
    if (!this.arranque) {
      const intento = this.arrancar();
      this.arranque = intento;
      // Si falla, se descarta para que el próximo encolado vuelva a intentarlo.
      intento.catch(() => {
        if (this.arranque === intento) this.arranque = null;
      });
    }
    return this.arranque;
  }

  async encolar(trabajo: TrabajoCorreo): Promise<void> {
    const boss = await this.obtenerBoss();
    const id = await boss.send(COLA_CORREOS, trabajo);
    // send() devuelve null si pg-boss descartó el trabajo (p. ej. cola con política que lo omite).
    if (id === null) throw new Error('pg-boss no aceptó el correo en la cola');
  }

  /** Detiene pg-boss sin cerrar el pool de la aplicación. */
  async cerrar(): Promise<void> {
    const arranque = this.arranque;
    this.arranque = null;
    if (!arranque) return;
    const boss = await arranque.catch(() => null);
    await boss?.stop({ graceful: true });
  }
}
