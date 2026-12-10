/**
 * Configuración del servidor: define y valida con zod las variables de entorno. Si falta o es
 * inválida alguna, el arranque falla con un mensaje claro. La usan `app.ts`, `server.ts` y los
 * workers.
 *
 * Diagramas: componentes (33), config (src) y Worker de correos (32); clases (21), cajas «utility»
 *   env, «type» Env.
 */
import { z } from 'zod';

/** Esquema de las variables de entorno, con sus valores por defecto para desarrollo. */
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().default('postgres://alfa:alfa@localhost:5432/alfa'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  // RNF-01: expiración de 60 minutos o menos.
  JWT_EXPIRA_MINUTOS: z.coerce.number().int().positive().max(60).default(60),
  CORS_ORIGEN: z.string().default('http://localhost:5173'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('alfa-soportes'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  // Soportes (CU-01): se cifran con AES-256-GCM antes de guardarlos (RNF-03).
  // Clave de 32 bytes en hexadecimal. Obligatoria en producción.
  SOPORTES_CLAVE: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'SOPORTES_CLAVE debe tener 64 caracteres hexadecimales')
    .optional(),
  // Sin S3_ENDPOINT, los soportes (cifrados) se guardan en esta carpeta local ('disco') o en
  // PostgreSQL ('postgres'), para servidores cuyo disco se borra al reiniciar (Render gratis).
  SOPORTES_DIR: z.string().default('uploads/soportes'),
  ALMACEN_SOPORTES: z.enum(['disco', 'postgres']).default('disco'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_REMITENTE: z.string().default('ALFA <no-responder@alfa.local>'),
  // Usuario y clave del SMTP; sin ellos se envía sin autenticación (Mailpit en local).
  SMTP_USUARIO: z.string().optional(),
  SMTP_CLAVE: z.string().optional(),
  // Despliegue en un solo servicio (Render): el worker de correos corre dentro de la API…
  WORKER_EN_PROCESO: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  // …y la API sirve también la web ya compilada (frontend/dist) desde esta carpeta.
  WEB_DIR: z.string().optional(),
  // Saltos de proxy de confianza para leer la IP real del cliente (req.ip). nginx en docker-compose: 1.
  // En Render el tráfico puede pasar por Cloudflare y por el balanceador: si el límite por IP deja
  // de distinguir a los usuarios, probar con 2. Un valor mayor al real permite falsear la IP con
  // el encabezado X-Forwarded-For; 0 no confía en ningún proxy.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  // Límite de intentos en las rutas públicas de autenticación (por correo; por IP, 5 veces más).
  // Sin LIMITE_AUTH queda activo salvo en las pruebas (NODE_ENV=test).
  LIMITE_AUTH: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  LIMITE_LOGIN_MAX: z.coerce.number().int().positive().default(10), // por 15 minutos
  LIMITE_RECUPERAR_MAX: z.coerce.number().int().positive().default(5), // por hora
  LIMITE_RESTABLECER_MAX: z.coerce.number().int().positive().default(10), // por 15 minutos, por IP
});

/**
 * Configuración ya validada y tipada.
 *
 * Diagramas: clases (21), caja «type» Env, fila «Alias de tipo», columna «Común a todos los
 *   módulos».
 */
export type Env = z.infer<typeof esquema>;

// Regla entre campos: en producción los soportes siempre deben cifrarse (RNF-03).
const esquemaConReglas = esquema.refine((e) => e.NODE_ENV !== 'production' || !!e.SOPORTES_CLAVE, {
  message: 'SOPORTES_CLAVE es obligatoria en producción',
  path: ['SOPORTES_CLAVE'],
});

/**
 * Valida las variables de entorno y devuelve la configuración tipada.
 * @param fuente de dónde leer las variables (por defecto `process.env`; las pruebas pasan un objeto).
 * @throws Error con la lista de variables inválidas.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/server.ts:13 (env)
 *   Antes:   backend/src/worker.ts:18 (main)
 * Diagramas: clases (21), caja «utility» env, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos»; componentes (33), config (src) y Worker de correos (32).
 */
export function cargarEnv(fuente: NodeJS.ProcessEnv = process.env): Env {
  const resultado = esquemaConReglas.safeParse(fuente);
  if (!resultado.success) {
    const errores = resultado.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Variables de entorno inválidas:\n${errores}`);
  }
  return resultado.data;
}
