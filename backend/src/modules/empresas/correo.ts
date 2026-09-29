import nodemailer from 'nodemailer';
import type { Env } from '../../config/env';

export interface Correo {
  para: string;
  asunto: string;
  cuerpo: string;
}

/**
 * Correos propios de CU-02 (recuperar la clave o definirla al crear la cuenta).
 * Los avisos de las solicitudes no pasan por aquí: son de CU-04 y van por la cola.
 */
export interface EnviadorCorreo {
  enviar(correo: Correo): Promise<void>;
}

export function crearEnviadorSmtp(env: Env): EnviadorCorreo {
  const transporte = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
  });
  return {
    async enviar({ para, asunto, cuerpo }) {
      await transporte.sendMail({
        from: env.SMTP_REMITENTE,
        to: para,
        subject: asunto,
        text: cuerpo,
      });
    },
  };
}

/**
 * Envía sin esperar la respuesta del servidor de correo: la petición del usuario
 * nunca se retrasa ni falla por el correo (mismo criterio que RNF-10).
 */
export function enviarEnSegundoPlano(enviador: EnviadorCorreo, correo: Correo): void {
  enviador.enviar(correo).catch((err: unknown) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[cu-02] no se pudo enviar el correo a ${correo.para}`, err);
    }
  });
}
