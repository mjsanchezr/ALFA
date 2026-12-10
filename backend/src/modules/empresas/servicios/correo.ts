// Capa de servicios de CU-02: envío de correos propios del módulo (recuperar clave, activar cuenta).
// Diagramas: componentes (33), empresas/servicios (src > modules > empresas); clases (21), cajas
//   Correo, «interface» EnviadorCorreo, «utility» correo.
import type { Env } from '../../../config/env';
import { crearTransporteSmtp } from '../../../shared/correo/transporte';

/**
 * Correo de texto plano a un destinatario.
 *
 * Diagramas: clases (21), caja Correo, fila «Datos de entrada y salida (DTO)», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface Correo {
  para: string;
  asunto: string;
  cuerpo: string;
}

/**
 * Correos propios de CU-02 (recuperar la clave o definirla al crear la cuenta).
 * Los avisos de las solicitudes no pasan por aquí: son de CU-04 y van por la cola.
 *
 * Diagramas: clases (21), caja «interface» EnviadorCorreo, fila «Contratos», columna «Empresas y
 *   seguridad (CU-02)».
 */
export interface EnviadorCorreo {
  enviar(correo: Correo): Promise<void>;
}

/**
 * Crea el enviador de CU-02 sobre el transporte SMTP común.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/correo/transporte.ts:18 (crearTransporteSmtp)
 * Diagramas: clases (21), caja «utility» correo, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
 */
export function crearEnviadorSmtp(env: Env): EnviadorCorreo {
  const transporte = crearTransporteSmtp(env);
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
 *
 * Secuencia: [EMR-01.16] recorrido «Registrar la empresa» (POST /api/empresas), paso 16 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-01.15 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:297 (enlace)
 *   Después: la respuesta vuelve a EMR-01.01 frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:160 (registrar)
 *   También es [USU-02.23] «Crear un usuario de la empresa»; [ACC-04.10] «Pedir el enlace para
 *     recuperar la clave».
 * Diagramas: clases (21), caja «utility» correo, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
 */
export function enviarEnSegundoPlano(enviador: EnviadorCorreo, correo: Correo): void {
  // El fallo del correo no se propaga: solo se registra (en las pruebas se silencia).
  enviador.enviar(correo).catch((err: unknown) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[cu-02] no se pudo enviar el correo a ${correo.para}`, err);
    }
  });
}
