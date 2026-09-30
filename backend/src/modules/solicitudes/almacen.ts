import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Env } from '../../config/env';

/**
 * Dónde se guardan los soportes (ya cifrados). Separado de la base de datos
 * (sección 11.4): S3 o equivalente (MinIO en local).
 */
export interface AlmacenSoportes {
  guardar(clave: string, contenido: Buffer): Promise<void>;
  leer(clave: string): Promise<Buffer>;
  eliminar(clave: string): Promise<void>;
}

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

  private ruta(clave: string): string {
    const ruta = path.resolve(this.carpeta, clave);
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

export function crearAlmacen(env: Env): AlmacenSoportes {
  return env.S3_ENDPOINT ? new AlmacenS3(env) : new AlmacenDisco(env.SOPORTES_DIR);
}
