/**
 * Redacción de los avisos (título y texto) que reciben empleados y personal de la empresa.
 * Capa de dominio puro: sin base de datos ni HTTP. Lo usa el servicio de notificaciones
 * al crear cada aviso interno y cada correo.
 *
 * Diagramas: componentes (33), notificaciones/dominio (src > modules > notificaciones); clases
 *   (21), cajas DatosMensaje, Mensaje, «utility» mensajes.
 */
import {
  ETIQUETA_ROL,
  type Destinatario,
  type EventoDominio,
  type PerfilEmpresa,
} from '@alfa/shared';

/**
 * Datos disponibles para redactar un aviso. Todo lo que pueda faltar es opcional.
 *
 * Diagramas: clases (21), caja DatosMensaje, fila «Funciones de apoyo», columna «Notificaciones
 *   (CU-04)».
 */
export interface DatosMensaje {
  evento: EventoDominio;
  /** A quién va dirigido: el empleado dueño de la solicitud o un rol de la empresa. */
  destinatario: Destinatario;
  perfil: PerfilEmpresa;
  /** Moneda de la empresa (ISO 4217), por ejemplo "VES". */
  moneda: string;
  nombreEmpleado?: string | null;
  montoSolicitado?: string | null;
  montoAprobable?: string | null;
  motivo?: string | null;
}

/**
 * Aviso ya redactado, listo para guardarse y mostrarse.
 *
 * Diagramas: clases (21), caja Mensaje, fila «Funciones de apoyo», columna «Notificaciones
 *   (CU-04)».
 */
export interface Mensaje {
  titulo: string;
  mensaje: string;
}

/** Formato aceptado de un monto: hasta 15 enteros y, opcional, 1 o 2 decimales. */
const MONTO = /^(\d{1,15})(?:\.(\d{1,2}))?$/;

/**
 * "1500.00" → "1.500,00 VES". Trabaja sobre el texto, sin convertir a número,
 * para no perder céntimos (RNF-08). Devuelve null si el monto falta o no es válido.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/notificaciones/dominio/mensajes.ts:95 (construirMensaje)
 * Diagramas: clases (21), caja «utility» mensajes, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/dominio (src > modules >
 *   notificaciones).
 */
export function formatearMonto(monto: string | null | undefined, moneda: string): string | null {
  const m = typeof monto === 'string' ? MONTO.exec(monto.trim()) : null;
  if (!m) return null;
  const enteros = m[1].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${enteros},${(m[2] ?? '').padEnd(2, '0')} ${moneda}`;
}

/**
 * Recorta espacios; devuelve null si el texto falta o queda vacío.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/notificaciones/dominio/mensajes.ts:95 (construirMensaje)
 * Diagramas: clases (21), caja «utility» mensajes, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/dominio (src > modules >
 *   notificaciones).
 */
const limpio = (texto: string | null | undefined): string | null => {
  const t = texto?.trim();
  return t ? t : null;
};

/**
 * Redacta el título y el texto de un aviso (UC-04.1). El texto cambia según quién
 * lo recibe: el empleado lee "tu solicitud"; el personal de la empresa lee el
 * nombre del empleado. Si falta un dato (nombre, montos, motivo) se omite la frase
 * en lugar de mostrar valores vacíos.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266 (avisar)
 *   Después: backend/src/modules/notificaciones/dominio/mensajes.ts:75 (limpio)
 *   Después: backend/src/modules/notificaciones/dominio/mensajes.ts:59 (formatearMonto)
 *   Después: backend/src/modules/notificaciones/dominio/mensajes.ts:117 (porMonto)
 * Diagramas: clases (21), caja «utility» mensajes, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/dominio (src > modules >
 *   notificaciones).
 */
export function construirMensaje(datos: DatosMensaje): Mensaje {
  const paraEmpleado = datos.destinatario === 'EMPLEADO_SOLICITANTE';
  const area = ETIQUETA_ROL[datos.perfil].TESORERIA;
  const nombre = limpio(datos.nombreEmpleado);
  const solicitado = formatearMonto(datos.montoSolicitado, datos.moneda);
  const aprobable = formatearMonto(datos.montoAprobable, datos.moneda);
  const motivo = limpio(datos.motivo);

  // Lo que se paga es el monto aprobable; si aún no existe, lo solicitado.
  const aPagar = aprobable ?? solicitado;
  const quien = nombre ?? 'Un empleado';
  const deQuien = nombre ? `de ${nombre}` : 'de un empleado';
  /**
   * Devuelve el texto « por » seguido del monto, para completar una frase del aviso; si no hay
   * monto, devuelve un texto vacío.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/dominio/mensajes.ts:95 (construirMensaje)
   * Diagramas: clases (21), caja «utility» mensajes, fila «Funciones de apoyo», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/dominio (src > modules >
   *   notificaciones).
   */
  const porMonto = (monto: string | null) => (monto ? ` por ${monto}` : '');

  // Un caso por evento de la solicitud; dentro de cada uno, el texto cambia según el destinatario.
  switch (datos.evento) {
    case 'solicitud_en_revision': {
      if (paraEmpleado) {
        return {
          titulo: 'Tu solicitud está en revisión',
          mensaje: `Enviamos tu solicitud${porMonto(solicitado)} a Recursos Humanos. Te avisaremos cuando tenga una decisión.`,
        };
      }
      const detalle = solicitado
        ? `${quien} solicitó ${solicitado}${aprobable ? ` (aprobable ${aprobable})` : ''}.`
        : `${quien} envió una solicitud de anticipo.`;
      return {
        titulo: 'Nueva solicitud lista para revisión',
        mensaje: `${detalle} Revísala y decide si la apruebas.`,
      };
    }

    case 'solicitud_aprobada': {
      if (paraEmpleado) {
        return {
          titulo: 'Tu solicitud fue aprobada',
          mensaje: `Tu solicitud${porMonto(aPagar)} fue aprobada. ${area} ejecutará el pago y te avisaremos cuando esté confirmado.`,
        };
      }
      if (datos.destinatario === 'TESORERIA') {
        return {
          titulo: 'Solicitud aprobada: pago por ejecutar',
          mensaje: `Se aprobó la solicitud ${deQuien}${porMonto(aPagar)}. A ${area} le corresponde ejecutar el pago y confirmarlo en ALFA.`,
        };
      }
      return {
        titulo: 'Solicitud aprobada',
        mensaje: `Se aprobó la solicitud ${deQuien}${porMonto(aPagar)}. ${area} ejecutará el pago.`,
      };
    }

    case 'solicitud_rechazada': {
      const razon = motivo ? ` Motivo: ${motivo}` : '';
      if (paraEmpleado) {
        return {
          titulo: 'Tu solicitud fue rechazada',
          mensaje: `Tu solicitud${porMonto(solicitado)} no fue aprobada.${razon}`,
        };
      }
      return {
        titulo: 'Solicitud rechazada',
        mensaje: `Se rechazó la solicitud ${deQuien}${porMonto(solicitado)}.${razon}`,
      };
    }

    case 'solicitud_cancelada': {
      if (paraEmpleado) {
        return {
          titulo: 'Cancelaste tu solicitud',
          mensaje: `Tu solicitud${porMonto(solicitado)} quedó cancelada y ya no se procesará.`,
        };
      }
      return {
        titulo: 'Solicitud cancelada por el empleado',
        mensaje: `${quien} canceló su solicitud${porMonto(solicitado)}. Ya no necesita tu revisión.`,
      };
    }

    case 'pago_confirmado': {
      if (paraEmpleado) {
        return {
          titulo: 'Recibiste tu anticipo',
          mensaje: `${area} confirmó el pago de tu anticipo${porMonto(aPagar)}. Revisa tu cuenta.`,
        };
      }
      return {
        titulo: 'Pago confirmado',
        mensaje: `${area} confirmó el pago${porMonto(aPagar)} a ${nombre ?? 'un empleado'}.`,
      };
    }
  }
}
