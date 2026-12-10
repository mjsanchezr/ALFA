/**
 * Genera en PDF la constancia de un anticipo pagado: el comprobante que conserva el trabajador y
 * que respalda el descuento del anticipo en la liquidación.
 *
 * Diagramas: componentes (33), solicitudes/dominio (src > modules > solicitudes); clases (21), sin
 *   caja: el archivo es del segundo Sprint y el diagrama publicado es anterior.
 */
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

/**
 * Color azul de la constancia: se usa en el nombre ALFA y en los títulos de sección.
 */
const AZUL = rgb(0.12, 0.31, 0.47);
/**
 * Color gris de la constancia, para los textos secundarios.
 */
const GRIS = rgb(0.35, 0.4, 0.47);
/**
 * Color verde de la constancia: resalta el monto pagado y el borde de su recuadro.
 */
const VERDE = rgb(0.1, 0.5, 0.3);

/**
 * Texto que se imprime en la constancia para cada canal de pago: contabilidad de la empresa o
 * fideicomiso.
 */
const ETIQUETA_CANAL: Record<CanalPago, string> = {
  CONTABILIDAD: 'Contabilidad de la empresa (Art. 143 LOTTT)',
  FIDEICOMISO: 'Fideicomiso de prestaciones sociales',
};

/**
 * Escribe una fecha con su hora en formato venezolano y hora de Caracas; si no hay fecha, deja una
 * raya.
 *
 * Secuencia: [SOL-10.28] recorrido «Descargar la constancia del pago» (GET
 *   /api/solicitudes/:id/constancia), paso 28 de 31.
 *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-10.27 backend/src/modules/solicitudes/dominio/planilla.ts:49 (etiquetaCausal)
 *   Después: SOL-10.29 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244 (registrarAuditoria)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
const fechaHora = (d: Date | null) =>
  d ? d.toLocaleString('es-VE', { timeZone: 'America/Caracas' }) : '—';

/**
 * Convierte una fecha AAAA-MM-DD en DD/MM/AAAA para imprimirla; si no hay fecha, deja una raya.
 *
 * Secuencia: [SOL-10.23] recorrido «Descargar la constancia del pago» (GET
 *   /api/solicitudes/:id/constancia), paso 23 de 31.
 *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-10.22 backend/src/modules/solicitudes/dominio/planilla.ts:64 (formatoMonto)
 *   Después: SOL-10.24 backend/src/modules/solicitudes/dominio/constancia.ts:166 (seccion)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
const fechaCivil = (texto: string | null) => {
  if (!texto) return '—';
  const [a, m, d] = texto.split('-');
  return `${d}/${m}/${a}`;
};

/**
 * Constancia de anticipo pagado (A4): el comprobante que el trabajador conserva y el que
 * respalda el descuento del anticipo en la liquidación (Art. 144 LOTTT).
 *
 * Secuencia: [SOL-10.19] recorrido «Descargar la constancia del pago» (GET
 *   /api/solicitudes/:id/constancia), paso 19 de 31.
 *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-10.18 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Después: SOL-10.20 backend/src/modules/solicitudes/dominio/constancia.ts:120 (texto)
 * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
 *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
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
  /**
   * Escribe un texto en la página de la constancia a la altura actual, con la posición horizontal,
   * la fuente, el tamaño y el color indicados.
   *
   * Secuencia: [SOL-10.20] recorrido «Descargar la constancia del pago» (GET
   *   /api/solicitudes/:id/constancia), paso 20 de 31.
   *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
   *   Antes:   SOL-10.19 backend/src/modules/solicitudes/dominio/constancia.ts:98 (generarConstancia)
   *   Después: SOL-10.21 backend/src/modules/solicitudes/dominio/planilla.ts:86 (imprimible)
   * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
   *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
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

  /**
   * Dibuja una sección de la constancia: el título en azul, una línea y una fila por dato (etiqueta
   * y valor), partiendo en renglones los valores largos.
   *
   * Secuencia: [SOL-10.24] recorrido «Descargar la constancia del pago» (GET
   *   /api/solicitudes/:id/constancia), paso 24 de 31.
   *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
   *   Antes:   SOL-10.23 backend/src/modules/solicitudes/dominio/constancia.ts:80 (fechaCivil)
   *   Después: SOL-10.25 backend/src/modules/solicitudes/dominio/planilla.ts:228 (linea)
   * Diagramas: clases (21), sin caja: el archivo es del segundo Sprint y el diagrama publicado es
   *   anterior; componentes (33), solicitudes/dominio (src > modules > solicitudes).
   */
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
