/**
 * Capa de datos: dónde se guardan los archivos de soporte. Cada almacén recibe bytes ya cifrados
 * (el cifrado lo hace el servicio, ver dominio/cifrado.ts) y los guarda bajo una clave. Los elige
 * `crearAlmacen` según el entorno; los usa ServicioGestionSolicitudes.
 *
 * Diagramas: componentes (33), solicitudes/datos (src > modules > solicitudes); clases (21), cajas
 *   «interface» AlmacenSoportes, «control» AlmacenS3, «control» AlmacenDisco, «control»
 *   AlmacenPostgres, «control» AlmacenMemoria, «utility» almacen.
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
 *
 * Diagramas: clases (21), caja «interface» AlmacenSoportes, fila «Contratos», columna «Solicitudes
 *   (CU-01)».
 */
export interface AlmacenSoportes {
  /** Guarda el contenido bajo la clave; si ya existía, lo reemplaza. */
  guardar(clave: string, contenido: Buffer): Promise<void>;
  /** Devuelve el contenido guardado; lanza error si la clave no existe. */
  leer(clave: string): Promise<Buffer>;
  /** Borra el contenido; no falla si no existía. */
  eliminar(clave: string): Promise<void>;
}

/**
 * Guarda en un bucket S3 (MinIO en desarrollo local). Los objetos son bytes cifrados opacos.
 *
 * Diagramas: clases (21), caja «control» AlmacenS3, fila «Implementaciones de los contratos»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
 *   solicitudes).
 */
export class AlmacenS3 implements AlmacenSoportes {
  private readonly s3: S3Client;

  /**
   * Crea el cliente de S3 con el servidor, la región y las credenciales de la configuración; usa el
   * estilo de rutas que necesita MinIO.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/solicitudes/datos/almacen.ts:330 (crearAlmacen)
   * Diagramas: clases (21), caja «control» AlmacenS3, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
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

  /**
   * Sube el contenido al bucket bajo la clave indicada.
   *
   * Diagramas: clases (21), caja «control» AlmacenS3, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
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

  /**
   * Descarga del bucket el contenido guardado bajo la clave; lanza un error si el objeto viene
   * vacío.
   *
   * Diagramas: clases (21), caja «control» AlmacenS3, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  async leer(clave: string): Promise<Buffer> {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }));
    if (!r.Body) throw new Error(`Soporte vacío: ${clave}`);
    return Buffer.from(await r.Body.transformToByteArray());
  }

  /**
   * Borra del bucket el objeto guardado bajo la clave.
   *
   * Diagramas: clases (21), caja «control» AlmacenS3, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  async eliminar(clave: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }));
  }
}

/**
 * Para desarrollo local sin MinIO: archivos (cifrados) en una carpeta.
 *
 * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
 *   solicitudes).
 */
export class AlmacenDisco implements AlmacenSoportes {
  /**
   * Recibe la carpeta local donde se guardan los archivos.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/solicitudes/datos/almacen.ts:330 (crearAlmacen)
   * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  constructor(private readonly carpeta: string) {}

  /**
   * Convierte la clave en una ruta dentro de la carpeta; rechaza claves que se salgan de ella.
   *
   * Secuencia: [SOL-03.20] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 20 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-03.19 backend/src/modules/solicitudes/datos/almacen.ts:171 (guardar)
   *   Después: SOL-03.21 backend/src/modules/solicitudes/dominio/cifrado.ts:121 (sha256)
   *   También es [SOL-04.14] «Quitar un soporte»; [SOL-05.48] «Enviar la solicitud»; [SOL-08.12]
   *     «Descargar un soporte».
   * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  private ruta(clave: string): string {
    const ruta = path.resolve(this.carpeta, clave);
    // Defensa contra recorrido de directorios: la ruta final debe quedar dentro de la carpeta base.
    if (!ruta.startsWith(path.resolve(this.carpeta) + path.sep)) {
      throw new Error('Clave de soporte inválida');
    }
    return ruta;
  }

  /**
   * Escribe el contenido en un archivo dentro de la carpeta, creando antes las subcarpetas que
   * falten.
   *
   * Secuencia: [SOL-03.19] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 19 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 13.
   *   Antes:   SOL-03.18 backend/src/modules/solicitudes/dominio/cifrado.ts:76 (cifrar)
   *   Después: SOL-03.20 backend/src/modules/solicitudes/datos/almacen.ts:147 (ruta)
   *   También es [SOL-05.47] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  async guardar(clave: string, contenido: Buffer): Promise<void> {
    const ruta = this.ruta(clave);
    await fs.mkdir(path.dirname(ruta), { recursive: true });
    await fs.writeFile(ruta, contenido);
  }

  /**
   * Lee de la carpeta el archivo que corresponde a la clave.
   *
   * Secuencia: [SOL-08.11] recorrido «Descargar un soporte» (GET
   *   /api/solicitudes/:id/soportes/:soporteId), paso 11 de 17.
   *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-08.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   *   Después: SOL-08.12 backend/src/modules/solicitudes/datos/almacen.ts:147 (ruta)
   * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  leer(clave: string): Promise<Buffer> {
    return fs.readFile(this.ruta(clave));
  }

  /**
   * Borra el archivo que corresponde a la clave; no falla si no existía.
   *
   * Secuencia: [SOL-03.23] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 23 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-03.22 backend/src/modules/solicitudes/datos/filas.ts:130 (aSoporte)
   *   Después: SOL-03.24 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763 (registrarFallo)
   *   También es [SOL-04.13] «Quitar un soporte»; [SOL-05.51] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» AlmacenDisco, fila «Implementaciones de los contratos»,
   *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
   *   solicitudes).
   */
  async eliminar(clave: string): Promise<void> {
    await fs.rm(this.ruta(clave), { force: true });
  }
}

/**
 * En PostgreSQL (tabla `soporte_contenido`, migración 002): para servidores sin S3 cuyo disco
 * se borra al reiniciar, como Render gratis. Los bytes llegan ya cifrados.
 *
 * Diagramas: clases (21), caja «control» AlmacenPostgres, fila «Implementaciones de los contratos»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
 *   solicitudes).
 */
export class AlmacenPostgres implements AlmacenSoportes {
  /**
   * Recibe el pool de conexiones a PostgreSQL donde se guardan los soportes.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/solicitudes/datos/almacen.ts:330 (crearAlmacen)
   * Diagramas: clases (21), caja «control» AlmacenPostgres, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  constructor(private readonly db: Pool) {}

  /**
   * Guarda el contenido en la tabla de soportes; si la clave ya existe, reemplaza el contenido y
   * actualiza la fecha de guardado.
   *
   * Diagramas: clases (21), caja «control» AlmacenPostgres, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async guardar(clave: string, contenido: Buffer): Promise<void> {
    // Si la clave ya existe se reemplaza el contenido y se actualiza la fecha de guardado.
    await this.db.query(
      `INSERT INTO soporte_contenido (clave, contenido) VALUES ($1, $2)
       ON CONFLICT (clave) DO UPDATE SET contenido = EXCLUDED.contenido, fecha_guardado = now()`,
      [clave, contenido],
    );
  }

  /**
   * Lee de la tabla el contenido guardado bajo la clave; lanza un error si no existe.
   *
   * Diagramas: clases (21), caja «control» AlmacenPostgres, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async leer(clave: string): Promise<Buffer> {
    const { rows } = await this.db.query<{ contenido: Buffer }>(
      'SELECT contenido FROM soporte_contenido WHERE clave = $1',
      [clave],
    );
    if (!rows[0]) throw new Error(`No existe el soporte ${clave}`);
    return rows[0].contenido;
  }

  /**
   * Borra de la tabla el contenido guardado bajo la clave.
   *
   * Diagramas: clases (21), caja «control» AlmacenPostgres, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async eliminar(clave: string): Promise<void> {
    await this.db.query('DELETE FROM soporte_contenido WHERE clave = $1', [clave]);
  }
}

/**
 * Para pruebas: guarda en memoria y deja ver qué quedó guardado.
 *
 * Diagramas: clases (21), caja «control» AlmacenMemoria, fila «Implementaciones de los contratos»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules >
 *   solicitudes).
 */
export class AlmacenMemoria implements AlmacenSoportes {
  readonly objetos = new Map<string, Buffer>();

  /**
   * Guarda en memoria una copia del contenido bajo la clave.
   *
   * Diagramas: clases (21), caja «control» AlmacenMemoria, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async guardar(clave: string, contenido: Buffer): Promise<void> {
    this.objetos.set(clave, Buffer.from(contenido));
  }

  /**
   * Devuelve el contenido guardado en memoria bajo la clave; lanza un error si no existe.
   *
   * Diagramas: clases (21), caja «control» AlmacenMemoria, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async leer(clave: string): Promise<Buffer> {
    const o = this.objetos.get(clave);
    if (!o) throw new Error(`No existe el soporte ${clave}`);
    return o;
  }

  /**
   * Quita de la memoria el contenido guardado bajo la clave.
   *
   * Diagramas: clases (21), caja «control» AlmacenMemoria, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/datos (src > modules
   *   > solicitudes).
   */
  async eliminar(clave: string): Promise<void> {
    this.objetos.delete(clave);
  }
}

/**
 * S3 si hay S3_ENDPOINT; si no, PostgreSQL o una carpeta local según ALMACEN_SOPORTES.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «utility» almacen, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/datos (src > modules > solicitudes).
 */
export function crearAlmacen(env: Env, db: Pool): AlmacenSoportes {
  if (env.S3_ENDPOINT) return new AlmacenS3(env);
  return env.ALMACEN_SOPORTES === 'postgres'
    ? new AlmacenPostgres(db)
    : new AlmacenDisco(env.SOPORTES_DIR);
}
