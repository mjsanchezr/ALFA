// Capa de dominio: reglas de contraseñas y del token de restablecimiento (bcrypt + JWT), sin acceso a la base de datos.
// Diagramas: componentes (33), empresas/dominio (src > modules > empresas); clases (21), caja
//   «utility» claves.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

/** Costo de bcrypt (RNF-01). 10 es el mismo del generador de datos. */
const COSTO_BCRYPT = 10;

/** bcrypt solo usa los primeros 72 bytes: más largo daría una falsa sensación de seguridad. */
export const esquemaClave = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .refine((c) => Buffer.byteLength(c, 'utf8') <= 72, 'La contraseña no puede superar 72 bytes');

/**
 * Genera el hash bcrypt de una contraseña; nunca se guarda la clave en claro.
 *
 * Secuencia: [EMR-01.09] recorrido «Registrar la empresa» (POST /api/empresas), paso 9 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-01.08 backend/src/modules/empresas/dominio/claves.ts:44 (hashInutilizable)
 *   Después: EMR-01.10 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 *   También es [USU-02.15] «Crear un usuario de la empresa»; [ACC-05.07] «Cambiar la clave con el
 *     enlace».
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export const hashearClave = (clave: string): Promise<string> => bcrypt.hash(clave, COSTO_BCRYPT);

/**
 * Hash de una clave aleatoria que nadie conoce: la cuenta nueva define la suya por correo.
 *
 * Secuencia: [EMR-01.08] recorrido «Registrar la empresa» (POST /api/empresas), paso 8 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint). Diagrama de secuencia 11,
 *     mensaje 11.
 *   Antes:   EMR-01.07 backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:226 (registrar)
 *   Después: EMR-01.09 backend/src/modules/empresas/dominio/claves.ts:30 (hashearClave)
 *   También es [USU-02.14] «Crear un usuario de la empresa».
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export const hashInutilizable = (): Promise<string> =>
  hashearClave(randomBytes(32).toString('base64url'));

// Hash fijo para comparar cuando el correo no existe: así la respuesta tarda lo
// mismo y no revela qué correos están registrados.
const HASH_SIMULADO = bcrypt.hashSync('clave-que-nunca-coincide', COSTO_BCRYPT);

/**
 * Compara una clave con su hash. Si el usuario no existe (`hash` null) compara contra un hash
 * simulado, para que el tiempo de respuesta no delate qué correos están registrados.
 *
 * Secuencia: [ACC-01.07] recorrido «Iniciar sesión» (POST /api/auth/login), paso 7 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-01.06 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:84 (buscarPorEmail)
 *   Después: ACC-01.08 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export function verificarClave(clave: string, hash: string | null): Promise<boolean> {
  return bcrypt.compare(clave, hash ?? HASH_SIMULADO);
}

// Evita que un JWT de otra clase (por ejemplo, el de sesión) sirva para restablecer la clave.
const PROPOSITO = 'restablecer-clave';

/** Minutos de validez del enlace para recuperar la clave. */
export const MINUTOS_ENLACE_RECUPERAR = 30;
/** Minutos de validez del enlace que recibe una cuenta nueva para definir su clave. */
export const MINUTOS_ENLACE_CUENTA_NUEVA = 72 * 60;

/**
 * Token para restablecer la clave. Se firma con el secreto del servidor MÁS el hash
 * actual de la clave: en cuanto la clave cambia, el token deja de servir (un solo uso)
 * sin necesidad de guardar tokens en la base.
 *
 * Secuencia: [EMR-01.14] recorrido «Registrar la empresa» (POST /api/empresas), paso 14 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-01.13 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:216 (enviarEnlaceCuentaNueva)
 *   Después: EMR-01.15 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:297 (enlace)
 *   También es [USU-02.21] «Crear un usuario de la empresa»; [ACC-04.08] «Pedir el enlace para
 *     recuperar la clave».
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export function firmarTokenRestablecer(
  usuarioId: string,
  hashActual: string,
  secreto: string,
  minutos: number,
): string {
  return jwt.sign({ proposito: PROPOSITO }, secreto + hashActual, {
    subject: usuarioId,
    expiresIn: minutos * 60,
  });
}

/**
 * Usuario al que dice pertenecer el token, sin verificarlo todavía.
 *
 * Secuencia: [ACC-05.06] recorrido «Cambiar la clave con el enlace» (POST
 *   /api/auth/restablecer-clave), paso 6 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-05.05 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:249 (restablecerClave)
 *   Después: ACC-05.07 backend/src/modules/empresas/dominio/claves.ts:30 (hashearClave)
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export function usuarioDelToken(token: string): string | null {
  const payload = jwt.decode(token);
  if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') return null;
  return payload.sub;
}

/**
 * true si el token está firmado con el hash actual, no venció y es de restablecimiento.
 *
 * Secuencia: [ACC-05.09] recorrido «Cambiar la clave con el enlace» (POST
 *   /api/auth/restablecer-clave), paso 9 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-05.08 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 *   Después: ACC-05.10 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 * Diagramas: clases (21), caja «utility» claves, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/dominio (src > modules > empresas).
 */
export function tokenRestablecerValido(
  token: string,
  hashActual: string,
  secreto: string,
): boolean {
  try {
    const payload = jwt.verify(token, secreto + hashActual);
    return typeof payload !== 'string' && payload.proposito === PROPOSITO;
  } catch {
    return false;
  }
}
