/**
 * Encolado de correos en pg-boss (cola de trabajos que vive en PostgreSQL). Capa de servicios:
 * la API solo deja el trabajo en la cola; el envío real y los reintentos los hace el worker
 * con `procesador-correos.ts`.
 *
 * Diagramas: componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32); clases (21), cajas «interface» EncoladorCorreos, «utility» encolador-correos,
 *   «interface» BossMinimo, «type» FabricaBoss, «control» EncoladorPgBoss.
 */
import type { Pool } from 'pg';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import { COLA_CORREOS, type TrabajoCorreo } from '../contrato';

/**
 * Quien deja un correo en la cola para que el worker lo envíe (RF-NOT-06).
 *
 * Diagramas: clases (21), caja «interface» EncoladorCorreos, fila «Contratos», columna
 *   «Notificaciones (CU-04)».
 */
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

/**
 * Lo mínimo que se usa de una instancia de pg-boss (permite probar con un doble).
 *
 * Diagramas: clases (21), caja «interface» BossMinimo, fila «Contratos», columna «Notificaciones
 *   (CU-04)».
 */
export interface BossMinimo {
  start(): Promise<unknown>;
  createQueue(nombre: string, opciones: typeof OPCIONES_COLA_CORREOS): Promise<unknown>;
  send(nombre: string, datos: object): Promise<string | null>;
  stop(opciones?: { graceful?: boolean; close?: boolean }): Promise<unknown>;
  on(evento: 'error', manejador: (err: Error) => void): unknown;
}

/**
 * Función que crea la instancia de pg-boss; en pruebas se reemplaza por un doble.
 *
 * Diagramas: clases (21), caja «type» FabricaBoss, fila «Alias de tipo», columna «Notificaciones
 *   (CU-04)».
 */
export type FabricaBoss = () => Promise<BossMinimo>;

/**
 * Fábrica de producción. pg-boss 12 es solo ESM, así que se carga con `import()` dentro
 * de la función (no en el nivel superior) para que Jest pueda importar este archivo.
 *
 * El API solo produce trabajos: reutiliza el pool de la aplicación, no arranca el
 * supervisor ni el programador, y deja el mantenimiento de la cola al worker.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/notificaciones/servicios/encolador-correos.ts:104 (constructor)
 * Diagramas: clases (21), caja «utility» encolador-correos, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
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
 *
 * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los contratos»,
 *   columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
export class EncoladorPgBoss implements EncoladorCorreos {
  private arranque: Promise<BossMinimo> | null = null;
  private readonly fabrica: FabricaBoss;

  /**
   * Recibe el pool de PostgreSQL y, de forma opcional, una fábrica de pg-boss; si no se pasa, usa
   * la de producción sobre ese pool.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
   *   Después: backend/src/modules/notificaciones/servicios/encolador-correos.ts:69 (fabricaPgBoss)
   * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  constructor(pool: Pool, fabrica?: FabricaBoss) {
    this.fabrica = fabrica ?? fabricaPgBoss(pool);
  }

  /**
   * Crea e inicia pg-boss y declara la cola. Si algo falla, lo detiene para no dejar conexiones abiertas.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/encolador-correos.ts:142 (obtenerBoss)
   * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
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

  /**
   * Devuelve la instancia compartida de pg-boss, arrancándola solo la primera vez.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/encolador-correos.ts:164 (encolar)
   *   Después: backend/src/modules/notificaciones/servicios/encolador-correos.ts:117 (arrancar)
   * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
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

  /**
   * Deja el correo en la cola; lanza si pg-boss no lo acepta, para que el llamador sepa que no quedó pendiente.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:348 (encolar)
   *   Después: backend/src/modules/notificaciones/servicios/encolador-correos.ts:142 (obtenerBoss)
   * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  async encolar(trabajo: TrabajoCorreo): Promise<void> {
    const boss = await this.obtenerBoss();
    const id = await boss.send(COLA_CORREOS, trabajo);
    // send() devuelve null si pg-boss descartó el trabajo (p. ej. cola con política que lo omite).
    if (id === null) throw new Error('pg-boss no aceptó el correo en la cola');
  }

  /**
   * Detiene pg-boss sin cerrar el pool de la aplicación.
   *
   * Diagramas: clases (21), caja «control» EncoladorPgBoss, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  async cerrar(): Promise<void> {
    const arranque = this.arranque;
    this.arranque = null;
    if (!arranque) return;
    const boss = await arranque.catch(() => null);
    await boss?.stop({ graceful: true });
  }
}
