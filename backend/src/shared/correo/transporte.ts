// Capa compartida: configuración del envío de correo (nodemailer) para CU-02 y CU-04.
// Diagramas: componentes (33), shared/correo (src > shared) y Worker de correos (32); clases (21),
//   caja «utility» transporte.
import nodemailer from 'nodemailer';
import type { Env } from '../../config/env';

/**
 * Transporte SMTP común a CU-02 (recuperar la clave) y al worker de CU-04 (avisos).
 * Con SMTP_USUARIO y SMTP_CLAVE se autentica (servidor de correo real o de pruebas en la
 * nube); sin ellos envía sin autenticación, como espera Mailpit en local.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/worker-correos.ts:32 (iniciarWorkerCorreos)
 *   Antes:   backend/src/modules/empresas/servicios/correo.ts:39 (crearEnviadorSmtp)
 * Diagramas: clases (21), caja «utility» transporte, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/correo (src > shared) y Worker de correos (32).
 */
export function crearTransporteSmtp(env: Env) {
  return nodemailer.createTransport(
    {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      // El puerto 465 usa TLS desde el inicio; los demás puertos negocian la seguridad después.
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USUARIO && env.SMTP_CLAVE
          ? { user: env.SMTP_USUARIO, pass: env.SMTP_CLAVE }
          : undefined,
    },
    { from: env.SMTP_REMITENTE },
  );
}
