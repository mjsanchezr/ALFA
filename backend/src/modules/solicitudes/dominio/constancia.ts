import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type { CanalPago } from '@alfa/shared';
import { etiquetaCausal, formatoMonto, imprimible, linea, partir } from './planilla';

/** Datos de la constancia de un anticipo pagado. */
export interface DatosConstancia {
  solicitudId: string;
  empresa: { nombre: string; rif: string };
  empleado: { nombre: string; cedula: string; area: string; cargo: string } | null;
  tipo: { nombre: string; baseLegal: string | null };
  causal: string;
  montoSolicitado: string;
  montoPagado: string;
  moneda: string;
  canal: CanalPago;
  referenciaPago: string;
  fechaEnvio: Date | null;
  fechaDecision: Date | null;
  fechaPago: Date | null;
  /** Fecha de pago declarada por Tesorería (AAAA-MM-DD). */
  fechaConfirmacion: string | null;
  emitida: Date;
}

const AZUL = rgb(0.12, 0.31, 0.47);
const GRIS = rgb(0.35, 0.4, 0.47);
const VERDE = rgb(0.1, 0.5, 0.3);

const ETIQUETA_CANAL: Record<CanalPago, string> = {
  CONTABILIDAD: 'Contabilidad de la empresa (Art. 143 LOTTT)',
  FIDEICOMISO: 'Fideicomiso de prestaciones sociales',
};

const fechaHora = (d: Date | null) =>
  d ? d.toLocaleString('es-VE', { timeZone: 'America/Caracas' }) : '—';

const fechaCivil = (texto: string | null) => {
  if (!texto) return '—';
  const [a, m, d] = texto.split('-');
  return `${d}/${m}/${a}`;
};

/**
 * Constancia de anticipo pagado (A4): el comprobante que el trabajador conserva y el que
 * respalda el descuento del anticipo en la liquidación (Art. 144 LOTTT).
 */
export async function generarConstancia(d: DatosConstancia): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Constancia de anticipo ${d.solicitudId}`);
  pdf.setProducer('ALFA');
  pdf.setCreationDate(d.emitida);
  const pagina = pdf.addPage([595.28, 841.89]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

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
  texto('Constancia de anticipo pagado', 50, negrita, 16);
  y -= 18;
  texto(`N.º ${d.solicitudId}`, 50, normal, 9, GRIS);
  y -= 30;

  // Resumen destacado
  pagina.drawRectangle({
    x: 50,
    y: y - 46,
    width: 495,
    height: 58,
    color: rgb(0.93, 0.97, 0.95),
    borderColor: VERDE,
    borderWidth: 0.8,
  });
  y -= 14;
  texto('Monto pagado', 62, normal, 9, GRIS);
  y -= 20;
  texto(formatoMonto(d.montoPagado, d.moneda), 62, negrita, 20, VERDE);
  texto(`Pagado el ${fechaCivil(d.fechaConfirmacion)} · Ref. ${d.referenciaPago}`, 300, normal, 10);
  y -= 44;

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
  seccion('Anticipo', [
    ['Tipo', d.tipo.nombre + (d.tipo.baseLegal ? ` (${d.tipo.baseLegal})` : '')],
    ['Causal', etiquetaCausal(d.causal)],
    ['Monto solicitado', formatoMonto(d.montoSolicitado, d.moneda)],
    ['Monto pagado', formatoMonto(d.montoPagado, d.moneda)],
    ['Canal de pago', ETIQUETA_CANAL[d.canal]],
    ['Referencia de pago', d.referenciaPago],
  ]);
  seccion('Recorrido', [
    ['Enviada por el trabajador', fechaHora(d.fechaEnvio)],
    ['Aprobada por RRHH', fechaHora(d.fechaDecision)],
    ['Pago registrado por Tesorería', fechaHora(d.fechaPago)],
  ]);

  const declaracion =
    'El monto indicado se entregó al trabajador como anticipo de la garantía de sus prestaciones ' +
    'sociales, conforme a los artículos 142 y 144 de la LOTTT, y se descontará de lo que le ' +
    'corresponda al finalizar la relación de trabajo. Esta constancia se genera a partir del registro ' +
    'de ALFA, donde cada paso quedó asentado con fecha, hora y responsable.';
  for (const renglon of partir(declaracion, normal, 9, 495)) {
    texto(renglon, 50, normal, 9, GRIS);
    y -= 13;
  }

  y = 60;
  linea(pagina, y + 12);
  texto(
    `Emitida por ALFA el ${d.emitida.toLocaleString('es-VE', { timeZone: 'America/Caracas' })}.`,
    50,
    normal,
    8,
    GRIS,
  );

  return Buffer.from(await pdf.save());
}
