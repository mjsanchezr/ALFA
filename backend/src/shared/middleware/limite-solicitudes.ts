// Capa de seguridad compartida: limita los intentos por ventana de tiempo (anti fuerza bruta).
// Diagramas: componentes (33), shared/middleware (src > shared); clases (21), cajas OpcionesLimite,
//   Contador, «utility» limite-solicitudes.
import type { Request, RequestHandler } from 'express';
import { ErrorHttp } from '../http/errores';

/**
 * Configuración del límite: cuántas solicitudes, en qué ventana y cómo se agrupan.
 *
 * Diagramas: clases (21), caja OpcionesLimite, fila «Datos de entrada y salida (DTO)», columna
 *   «Común a todos los módulos».
 */
export interface OpcionesLimite {
  /** Solicitudes permitidas por clave dentro de la ventana. */
  maximo: number;
  ventanaMs: number;
  /** Clave que se cuenta (IP, correo…). Sin clave, la solicitud no se cuenta. */
  clave: (req: Request) => string | undefined;
}

/**
 * Solicitudes contadas de una clave y el instante en que su ventana se reinicia.
 *
 * Diagramas: clases (21), caja Contador, fila «Datos de entrada y salida (DTO)», columna «Común a
 *   todos los módulos».
 */
interface Contador {
  cuenta: number;
  reinicio: number;
}

/** Por encima de este número de claves se descartan las ventanas ya vencidas. */
const MAX_CLAVES = 10_000;

/**
 * Límite de solicitudes de ventana fija, en memoria (una instancia de la API).
 * Al superarlo responde 429 DEMASIADAS_SOLICITUDES con la cabecera Retry-After.
 * Protege las rutas públicas de autenticación de la fuerza bruta y del envío masivo de correos.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:139 (limites)
 * Diagramas: clases (21), caja «utility» limite-solicitudes, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export function limitarSolicitudes(
  { maximo, ventanaMs, clave }: OpcionesLimite,
  ahora: () => number = Date.now,
): RequestHandler {
  // Contadores en memoria: se pierden al reiniciar y no se comparten entre instancias.
  const contadores = new Map<string, Contador>();

  return (req, res, next) => {
    const k = clave(req);
    if (k === undefined) {
      next();
      return;
    }
    const t = ahora();
    // Limpieza para que el mapa no crezca sin límite: se eliminan las ventanas ya vencidas.
    if (contadores.size > MAX_CLAVES) {
      for (const [c, v] of contadores) if (v.reinicio <= t) contadores.delete(c);
    }
    let contador = contadores.get(k);
    // Primera solicitud de la clave, o su ventana ya venció: se empieza a contar de nuevo.
    if (!contador || contador.reinicio <= t) {
      contador = { cuenta: 0, reinicio: t + ventanaMs };
      contadores.set(k, contador);
    }
    contador.cuenta += 1;
    // Superado el máximo: 429 e indicación de cuánto esperar (cabecera Retry-After, en segundos).
    if (contador.cuenta > maximo) {
      const segundos = Math.ceil((contador.reinicio - t) / 1000);
      res.set('Retry-After', String(segundos));
      next(
        new ErrorHttp(
          429,
          'DEMASIADAS_SOLICITUDES',
          `Demasiados intentos. Intenta de nuevo en ${Math.ceil(segundos / 60)} minuto(s).`,
        ),
      );
      return;
    }
    next();
  };
}

/**
 * IP del cliente (con `trust proxy`, la que informa el proxy de confianza).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:139 (limites)
 * Diagramas: clases (21), caja «utility» limite-solicitudes, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export const porIp = (req: Request): string => `ip:${req.ip ?? 'desconocida'}`;

/**
 * Correo del cuerpo, normalizado. Si no viene, no se cuenta (la validación responderá 400).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:139 (limites)
 * Diagramas: clases (21), caja «utility» limite-solicitudes, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export const porCorreo = (req: Request): string | undefined => {
  const email: unknown = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? `correo:${email.trim().toLowerCase()}` : undefined;
};
