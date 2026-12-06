/**
 * Capa de dominio: genera en PDF la planilla de la solicitud (RN-07). Funciona solo con los datos
 * que recibe; no consulta la base de datos. La llama ServicioGestionSolicitudes.enviar.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { ETIQUETA_CAUSAL, type CausalPrestaciones } from '@alfa/shared';

/** Datos que se imprimen en la planilla de solicitud (RN-07: la genera ALFA). */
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
const GRIS = rgb(0.35, 0.4, 0.47);

/** Nombre legible de la causal; si no es una conocida, muestra el texto tal cual. */
export const etiquetaCausal = (causal: string) =>
  ETIQUETA_CAUSAL[causal as CausalPrestaciones] ?? causal;

/** "1500.00" -> "1.500,00 VES": puntos para miles y coma para decimales, como se escribe en Venezuela. */
export const formatoMonto = (monto: string, moneda: string) => {
  const [enteros, decimales] = monto.split('.');
  return `${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales} ${moneda}`;
};

/**
 * Las fuentes estándar de PDF solo cubren WinAnsi (incluye tildes y ñ).
 * Cualquier otro carácter se reemplaza para que la generación nunca falle.
 */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
/** Cambia por "?" los caracteres que la fuente estándar del PDF no puede dibujar. */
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

/** Genera la planilla en PDF (A4). */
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

/** Dibuja una línea horizontal gris de margen a margen. */
export function linea(pagina: PDFPage, y: number) {
  pagina.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.5, color: GRIS });
}

/** Parte un texto en renglones que caben en `ancho` puntos. */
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
