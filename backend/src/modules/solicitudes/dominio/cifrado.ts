/**
 * Capa de dominio: cifrado y huella de los soportes. Lo usa ServicioGestionSolicitudes para cifrar
 * antes de guardar en el almacén y descifrar al descargar.
 *
 * Diagramas: componentes (33), solicitudes/dominio (src > modules > solicitudes); clases (21),
 *   cajas «utility» cifrado, «control» Cifrador.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Cifrado de soportes en reposo (RNF-03) con AES-256-GCM.
 * Formato guardado: versión (1 byte) | iv (12 bytes) | etiqueta (16 bytes) | contenido cifrado.
 * La etiqueta de GCM detecta cualquier alteración del archivo guardado.
 */
const VERSION = 1;
/**
 * Largo en bytes del vector de inicialización (IV) que se genera al azar en cada cifrado: 12.
 */
const LARGO_IV = 12;
/**
 * Largo en bytes de la etiqueta de GCM, la que detecta si el archivo cifrado fue alterado: 16.
 */
const LARGO_ETIQUETA = 16;

/**
 * Cifra y descifra buffers con una clave de 32 bytes.
 *
 * Diagramas: clases (21), caja «control» Cifrador, fila «Servicios», columna «Solicitudes (CU-01)»;
 *   componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export class Cifrador {
  private readonly clave: Buffer;

  /**
   * Recibe la clave en hexadecimal (64 caracteres); lanza error si no equivale a 32 bytes.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/solicitudes/dominio/cifrado.ts:57 (desdeEntorno)
   * Diagramas: clases (21), caja «control» Cifrador, fila «Servicios», columna «Solicitudes
   *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
  constructor(claveHex: string) {
    this.clave = Buffer.from(claveHex, 'hex');
    if (this.clave.length !== 32) throw new Error('La clave de cifrado debe tener 32 bytes');
  }

  /**
   * Sin SOPORTES_CLAVE (solo desarrollo y pruebas) se deriva una clave del secreto JWT.
   * En producción la variable es obligatoria (ver config/env.ts).
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/app.ts:89 (crearApp)
   * Diagramas: clases (21), caja «control» Cifrador, fila «Servicios», columna «Solicitudes
   *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
  static desdeEntorno(claveHex: string | undefined, secretoRespaldo: string): Cifrador {
    return new Cifrador(
      claveHex ?? createHash('sha256').update(`alfa-soportes:${secretoRespaldo}`).digest('hex'),
    );
  }

  /**
   * Cifra con un IV aleatorio nuevo en cada llamada y devuelve el formato versión|iv|etiqueta|datos.
   *
   * Secuencia: [SOL-03.18] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 18 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 12.
   *   Antes:   SOL-03.17 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1616 (guardarSoporte)
   *   Después: SOL-03.19 backend/src/modules/solicitudes/datos/almacen.ts:171 (guardar)
   *   También es [SOL-05.46] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» Cifrador, fila «Servicios», columna «Solicitudes
   *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
  cifrar(contenido: Buffer): Buffer {
    const iv = randomBytes(LARGO_IV);
    const cifrador = createCipheriv('aes-256-gcm', this.clave, iv);
    const cifrado = Buffer.concat([cifrador.update(contenido), cifrador.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, cifrador.getAuthTag(), cifrado]);
  }

  /**
   * Revierte `cifrar`; lanza error si el formato es desconocido o si el archivo fue alterado.
   *
   * Secuencia: [SOL-08.13] recorrido «Descargar un soporte» (GET
   *   /api/solicitudes/:id/soportes/:soporteId), paso 13 de 17.
   *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-08.12 backend/src/modules/solicitudes/datos/almacen.ts:147 (ruta)
   *   Después: SOL-08.14 backend/src/modules/solicitudes/dominio/cifrado.ts:121 (sha256)
   * Diagramas: clases (21), caja «control» Cifrador, fila «Servicios», columna «Solicitudes
   *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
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

/**
 * Huella SHA-256 en hexadecimal; se guarda al subir y se compara al descargar para detectar corrupción.
 *
 * Secuencia: [SOL-03.21] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   21 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.20 backend/src/modules/solicitudes/datos/almacen.ts:147 (ruta)
 *   Después: SOL-03.22 backend/src/modules/solicitudes/datos/filas.ts:130 (aSoporte)
 *   También es [SOL-05.49] «Enviar la solicitud»; [SOL-08.14] «Descargar un soporte».
 * Diagramas: clases (21), caja «utility» cifrado, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export const sha256 = (contenido: Buffer): string =>
  createHash('sha256').update(contenido).digest('hex');
