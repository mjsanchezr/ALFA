/**
 * Capa de dominio: genera en PDF la planilla de la solicitud (RN-07). Funciona solo con los datos
 * que recibe; no consulta la base de datos. La llama ServicioGestionSolicitudes.enviar.
 *
 * Diagramas: componentes (33), solicitudes/dominio (src > modules > solicitudes); clases (21),
 *   cajas DatosPlanilla, «utility» planilla.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { ETIQUETA_CAUSAL, type CausalPrestaciones } from '@alfa/shared';

/**
 * Datos que se imprimen en la planilla de solicitud (RN-07: la genera ALFA).
 *
 * Diagramas: clases (21), caja DatosPlanilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)».
 */
export interface DatosPlanilla {
  solicitudId: string;
  fecha: Date;
  empresa: { nombre: string; rif: string };
  empleado: { nombre: string; cedula: string; area: string; cargo: string } | null;
  tipo: { nombre: string; baseLegal: string | null };
  causal: string;
  montoSolicitado: string;
  montoAprobable: string;
  moneda: string;
}

// Colores de la planilla: azul para títulos y gris para textos secundarios.
const AZUL = rgb(0.12, 0.31, 0.47);
/**
 * Color gris de la planilla, para los textos secundarios y las líneas.
 */
const GRIS = rgb(0.35, 0.4, 0.47);

/**
 * Nombre legible de la causal; si no es una conocida, muestra el texto tal cual.
 *
 * Secuencia: [SOL-05.43] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   43 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.42 backend/src/modules/solicitudes/dominio/planilla.ts:244 (partir)
 *   Después: SOL-05.44 backend/src/modules/solicitudes/dominio/planilla.ts:64 (formatoMonto)
 *   También es [SOL-10.27] «Descargar la constancia del pago».
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export const etiquetaCausal = (causal: string) =>
  ETIQUETA_CAUSAL[causal as CausalPrestaciones] ?? causal;

/**
 * "1500.00" -> "1.500,00 VES": puntos para miles y coma para decimales, como se escribe en Venezuela.
 *
 * Secuencia: [SOL-05.44] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   44 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.43 backend/src/modules/solicitudes/dominio/planilla.ts:49 (etiquetaCausal)
 *   Después: SOL-05.45 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1616 (guardarSoporte)
 *   También es [SOL-10.22] «Descargar la constancia del pago».
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export const formatoMonto = (monto: string, moneda: string) => {
  const [enteros, decimales] = monto.split('.');
  return `${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales} ${moneda}`;
};

/**
 * Las fuentes estándar de PDF solo cubren WinAnsi (incluye tildes y ñ).
 * Cualquier otro carácter se reemplaza para que la generación nunca falle.
 */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
/**
 * Cambia por "?" los caracteres que la fuente estándar del PDF no puede dibujar.
 *
 * Secuencia: [SOL-05.39] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   39 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.38 backend/src/modules/solicitudes/dominio/planilla.ts:133 (texto)
 *   Después: SOL-05.40 backend/src/modules/solicitudes/dominio/planilla.ts:158 (seccion)
 *   También es [SOL-10.21] «Descargar la constancia del pago».
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export const imprimible = (texto: string) =>
  [...texto]
    .map((c) => {
      const code = c.codePointAt(0) ?? 0;
      return (code >= 0x20 && code <= 0x7e) ||
        (code >= 0xa0 && code <= 0xff) ||
        WIN_ANSI_EXTRA.has(c)
        ? c
        : '?';
    })
    .join('');

/**
 * Genera la planilla en PDF (A4).
 *
 * Secuencia: [SOL-05.37] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   37 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 34,
 *     mensaje 20; 05, mensaje 38.
 *   Antes:   SOL-05.36 backend/src/modules/solicitudes/dominio/montos.ts:63 (aMonto)
 *   Después: SOL-05.38 backend/src/modules/solicitudes/dominio/planilla.ts:133 (texto)
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export async function generarPlanilla(d: DatosPlanilla): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Planilla de solicitud ${d.solicitudId}`);
  pdf.setProducer('ALFA');
  pdf.setCreationDate(d.fecha);
  const pagina = pdf.addPage([595.28, 841.89]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  // `y` es la posición vertical actual; en PDF el origen está abajo, así que se va restando.
  let y = 790;
  /**
   * Escribe un texto en la página de la planilla a la altura actual, con la posición horizontal, la
   * fuente, el tamaño y el color indicados.
   *
   * Secuencia: [SOL-05.38] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   38 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.37 backend/src/modules/solicitudes/dominio/planilla.ts:110 (generarPlanilla)
   *   Después: SOL-05.39 backend/src/modules/solicitudes/dominio/planilla.ts:86 (imprimible)
   * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
  const texto = (t: string, x: number, fuente: PDFFont, tam: number, color = rgb(0, 0, 0)) =>
    pagina.drawText(imprimible(t), { x, y, size: tam, font: fuente, color });

  texto('ALFA', 50, negrita, 22, AZUL);
  texto(
    'Adelanto de Liquidez Fácil y Anticipado',
    50 + negrita.widthOfTextAtSize('ALFA ', 22),
    normal,
    10,
    GRIS,
  );
  y -= 34;
  texto('Planilla de solicitud de anticipo', 50, negrita, 16);
  y -= 18;
  texto(`N.º ${d.solicitudId}`, 50, normal, 9, GRIS);
  y -= 30;

  // Dibuja un título con una línea y luego pares etiqueta/valor; los valores largos se parten en renglones.
  // Secuencia: [SOL-05.40] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
  //   40 de 69.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-05.39 backend/src/modules/solicitudes/dominio/planilla.ts:86 (imprimible)
  //   Después: SOL-05.41 backend/src/modules/solicitudes/dominio/planilla.ts:228 (linea)
  // Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
  const seccion = (titulo: string, filas: [string, string][]) => {
    texto(titulo, 50, negrita, 11, AZUL);
    y -= 6;
    linea(pagina, y);
    y -= 16;
    for (const [etiqueta, valor] of filas) {
      texto(etiqueta, 50, negrita, 10);
      for (const renglon of partir(valor, normal, 10, 330)) {
        texto(renglon, 215, normal, 10);
        y -= 14;
      }
      y -= 2;
    }
    y -= 12;
  };

  seccion('Empresa', [
    ['Razón social', d.empresa.nombre],
    ['RIF', d.empresa.rif],
  ]);
  seccion(
    'Trabajador',
    d.empleado
      ? [
          ['Nombre', d.empleado.nombre],
          ['Cédula', d.empleado.cedula],
          ['Área', d.empleado.area],
          ['Cargo', d.empleado.cargo],
        ]
      : [['Nombre', 'No disponible']],
  );
  seccion('Solicitud', [
    ['Tipo de anticipo', d.tipo.nombre + (d.tipo.baseLegal ? ` (${d.tipo.baseLegal})` : '')],
    ['Causal', etiquetaCausal(d.causal)],
    ['Monto solicitado', formatoMonto(d.montoSolicitado, d.moneda)],
    ['Monto aprobable', formatoMonto(d.montoAprobable, d.moneda)],
    ['Fecha de envío', d.fecha.toLocaleString('es-VE', { timeZone: 'America/Caracas' })],
  ]);

  // Declaración fija; menciona la garantía de prestaciones (Arts. 142 y 144 LOTTT).
  const declaracion =
    'Declaro que la información suministrada es verdadera y que el anticipo será destinado a la causal ' +
    'indicada, respaldada por el presupuesto adjunto. El monto aprobable se calculó con el saldo ' +
    'disponible de la garantía de prestaciones sociales (Arts. 142 y 144 LOTTT) al momento del envío ' +
    'y queda sujeto a la aprobación del Administrador de RRHH.';
  for (const renglon of partir(declaracion, normal, 9, 495)) {
    texto(renglon, 50, normal, 9, GRIS);
    y -= 13;
  }

  // Pie de página fijo.
  y = 60;
  linea(pagina, y + 12);
  texto('Documento generado automáticamente por ALFA al enviar la solicitud.', 50, normal, 8, GRIS);

  return Buffer.from(await pdf.save());
}

/**
 * Dibuja una línea horizontal gris de margen a margen.
 *
 * Secuencia: [SOL-05.41] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   41 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.40 backend/src/modules/solicitudes/dominio/planilla.ts:158 (seccion)
 *   Después: SOL-05.42 backend/src/modules/solicitudes/dominio/planilla.ts:244 (partir)
 *   También es [SOL-10.25] «Descargar la constancia del pago».
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function linea(pagina: PDFPage, y: number) {
  pagina.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.5, color: GRIS });
}

/**
 * Parte un texto en renglones que caben en `ancho` puntos.
 *
 * Secuencia: [SOL-05.42] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   42 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.41 backend/src/modules/solicitudes/dominio/planilla.ts:228 (linea)
 *   Después: SOL-05.43 backend/src/modules/solicitudes/dominio/planilla.ts:49 (etiquetaCausal)
 *   También es [SOL-10.26] «Descargar la constancia del pago».
 * Diagramas: clases (21), caja «utility» planilla, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function partir(t: string, fuente: PDFFont, tam: number, ancho: number): string[] {
  const renglones: string[] = [];
  let actual = '';
  for (const palabra of imprimible(t).split(/\s+/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, tam) > ancho && actual) {
      renglones.push(actual);
      actual = palabra;
    } else {
      actual = prueba;
    }
  }
  if (actual) renglones.push(actual);
  return renglones.length ? renglones : [''];
}
