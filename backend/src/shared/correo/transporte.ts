import nodemailer from 'nodemailer';
import type { Env } from '../../config/env';

/**
 * Transporte SMTP común a CU-02 (recuperar la clave) y al worker de CU-04 (avisos).
 * Con SMTP_USUARIO y SMTP_CLAVE se autentica (servidor de correo real o de pruebas en la
 * nube); sin ellos envía sin autenticación, como espera Mailpit en local.
 */
export function crearTransporteSmtp(env: Env) {
  return nodemailer.createTransport(
    {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USUARIO && env.SMTP_CLAVE
          ? { user: env.SMTP_USUARIO, pass: env.SMTP_CLAVE }
          : undefined,
    },
    { from: env.SMTP_REMITENTE },
  );
}
