// Capa de dominio: reglas de contraseñas y del token de restablecimiento (bcrypt + JWT), sin acceso a la base de datos.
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

/** Genera el hash bcrypt de una contraseña; nunca se guarda la clave en claro. */
export const hashearClave = (clave: string): Promise<string> => bcrypt.hash(clave, COSTO_BCRYPT);

/** Hash de una clave aleatoria que nadie conoce: la cuenta nueva define la suya por correo. */
export const hashInutilizable = (): Promise<string> =>
  hashearClave(randomBytes(32).toString('base64url'));

// Hash fijo para comparar cuando el correo no existe: así la respuesta tarda lo
// mismo y no revela qué correos están registrados.
const HASH_SIMULADO = bcrypt.hashSync('clave-que-nunca-coincide', COSTO_BCRYPT);

/**
 * Compara una clave con su hash. Si el usuario no existe (`hash` null) compara contra un hash
 * simulado, para que el tiempo de respuesta no delate qué correos están registrados.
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

/** Usuario al que dice pertenecer el token, sin verificarlo todavía. */
export function usuarioDelToken(token: string): string | null {
  const payload = jwt.decode(token);
  if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') return null;
  return payload.sub;
}

/** true si el token está firmado con el hash actual, no venció y es de restablecimiento. */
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
