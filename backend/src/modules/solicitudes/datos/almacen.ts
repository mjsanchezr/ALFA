/**
 * Capa de datos: dónde se guardan los archivos de soporte. Cada almacén recibe bytes ya cifrados
 * (el cifrado lo hace el servicio, ver dominio/cifrado.ts) y los guarda bajo una clave. Los elige
 * `crearAlmacen` según el entorno; los usa ServicioGestionSolicitudes.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Pool } from 'pg';
import type { Env } from '../../../config/env';

/**
 * Dónde se guardan los soportes (ya cifrados). Separado de la base de datos
 * (sección 11.4): S3 o equivalente (MinIO en local).
 */
export interface AlmacenSoportes {
  /** Guarda el contenido bajo la clave; si ya existía, lo reemplaza. */
  guardar(clave: string, contenido: Buffer): Promise<void>;
  /** Devuelve el contenido guardado; lanza error si la clave no existe. */
  leer(clave: string): Promise<Buffer>;
  /** Borra el contenido; no falla si no existía. */
  eliminar(clave: string): Promise<void>;
}

/** Guarda en un bucket S3 (MinIO en desarrollo local). Los objetos son bytes cifrados opacos. */
export class AlmacenS3 implements AlmacenSoportes {
  private readonly s3: S3Client;

  constructor(private readonly env: Env) {
    this.s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true, // MinIO
      credentials:
        env.S3_ACCESS_KEY && env.S3_SECRET_KEY
          ? { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY }
          : undefined,
    });
  }

  async guardar(clave: string, contenido: Buffer): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.env.S3_BUCKET,
        Key: clave,
        Body: contenido,
        ContentType: 'application/octet-stream',
      }),
    );
  }

  async leer(clave: string): Promise<Buffer> {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }));
    if (!r.Body) throw new Error(`Soporte vacío: ${clave}`);
    return Buffer.from(await r.Body.transformToByteArray());
  }

  async eliminar(clave: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }));
  }
}

/** Para desarrollo local sin MinIO: archivos (cifrados) en una carpeta. */
export class AlmacenDisco implements AlmacenSoportes {
  constructor(private readonly carpeta: string) {}

  /** Convierte la clave en una ruta dentro de la carpeta; rechaza claves que se salgan de ella. */
  private ruta(clave: string): string {
    const ruta = path.resolve(this.carpeta, clave);
    // Defensa contra recorrido de directorios: la ruta final debe quedar dentro de la carpeta base.
    if (!ruta.startsWith(path.resolve(this.carpeta) + path.sep)) {
      throw new Error('Clave de soporte inválida');
    }
    return ruta;
  }

  async guardar(clave: string, contenido: Buffer): Promise<void> {
    const ruta = this.ruta(clave);
    await fs.mkdir(path.dirname(ruta), { recursive: true });
    await fs.writeFile(ruta, contenido);
  }

  leer(clave: string): Promise<Buffer> {
    return fs.readFile(this.ruta(clave));
  }

  async eliminar(clave: string): Promise<void> {
    await fs.rm(this.ruta(clave), { force: true });
  }
}

/**
 * En PostgreSQL (tabla `soporte_contenido`, migración 002): para servidores sin S3 cuyo disco
 * se borra al reiniciar, como Render gratis. Los bytes llegan ya cifrados.
 */
export class AlmacenPostgres implements AlmacenSoportes {
  constructor(private readonly db: Pool) {}

  async guardar(clave: string, contenido: Buffer): Promise<void> {
    // Si la clave ya existe se reemplaza el contenido y se actualiza la fecha de guardado.
    await this.db.query(
      `INSERT INTO soporte_contenido (clave, contenido) VALUES ($1, $2)
       ON CONFLICT (clave) DO UPDATE SET contenido = EXCLUDED.contenido, fecha_guardado = now()`,
      [clave, contenido],
    );
  }

  async leer(clave: string): Promise<Buffer> {
    const { rows } = await this.db.query<{ contenido: Buffer }>(
      'SELECT contenido FROM soporte_contenido WHERE clave = $1',
      [clave],
    );
    if (!rows[0]) throw new Error(`No existe el soporte ${clave}`);
    return rows[0].contenido;
  }

  async eliminar(clave: string): Promise<void> {
    await this.db.query('DELETE FROM soporte_contenido WHERE clave = $1', [clave]);
  }
}

/** Para pruebas: guarda en memoria y deja ver qué quedó guardado. */
export class AlmacenMemoria implements AlmacenSoportes {
  readonly objetos = new Map<string, Buffer>();

  async guardar(clave: string, contenido: Buffer): Promise<void> {
    this.objetos.set(clave, Buffer.from(contenido));
  }

  async leer(clave: string): Promise<Buffer> {
    const o = this.objetos.get(clave);
    if (!o) throw new Error(`No existe el soporte ${clave}`);
    return o;
  }

  async eliminar(clave: string): Promise<void> {
    this.objetos.delete(clave);
  }
}

/** S3 si hay S3_ENDPOINT; si no, PostgreSQL o una carpeta local según ALMACEN_SOPORTES. */
export function crearAlmacen(env: Env, db: Pool): AlmacenSoportes {
  if (env.S3_ENDPOINT) return new AlmacenS3(env);
  return env.ALMACEN_SOPORTES === 'postgres'
    ? new AlmacenPostgres(db)
    : new AlmacenDisco(env.SOPORTES_DIR);
}
