import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Cifrado de soportes en reposo (RNF-03) con AES-256-GCM.
 * Formato guardado: versión (1 byte) | iv (12 bytes) | etiqueta (16 bytes) | contenido cifrado.
 * La etiqueta de GCM detecta cualquier alteración del archivo guardado.
 */
const VERSION = 1;
const LARGO_IV = 12;
const LARGO_ETIQUETA = 16;

export class Cifrador {
  private readonly clave: Buffer;

  constructor(claveHex: string) {
    this.clave = Buffer.from(claveHex, 'hex');
    if (this.clave.length !== 32) throw new Error('La clave de cifrado debe tener 32 bytes');
  }

  /**
   * Sin SOPORTES_CLAVE (solo desarrollo y pruebas) se deriva una clave del secreto JWT.
   * En producción la variable es obligatoria (ver config/env.ts).
   */
  static desdeEntorno(claveHex: string | undefined, secretoRespaldo: string): Cifrador {
    return new Cifrador(
      claveHex ?? createHash('sha256').update(`alfa-soportes:${secretoRespaldo}`).digest('hex'),
    );
  }

  cifrar(contenido: Buffer): Buffer {
    const iv = randomBytes(LARGO_IV);
    const cifrador = createCipheriv('aes-256-gcm', this.clave, iv);
    const cifrado = Buffer.concat([cifrador.update(contenido), cifrador.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, cifrador.getAuthTag(), cifrado]);
  }

  descifrar(guardado: Buffer): Buffer {
    if (guardado.length < 1 + LARGO_IV + LARGO_ETIQUETA || guardado[0] !== VERSION) {
      throw new Error('Formato de soporte cifrado desconocido');
    }
    const iv = guardado.subarray(1, 1 + LARGO_IV);
    const etiqueta = guardado.subarray(1 + LARGO_IV, 1 + LARGO_IV + LARGO_ETIQUETA);
    const descifrador = createDecipheriv('aes-256-gcm', this.clave, iv);
    descifrador.setAuthTag(etiqueta);
    return Buffer.concat([
      descifrador.update(guardado.subarray(1 + LARGO_IV + LARGO_ETIQUETA)),
      descifrador.final(),
    ]);
  }
}

export const sha256 = (contenido: Buffer): string =>
  createHash('sha256').update(contenido).digest('hex');
