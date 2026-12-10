/**
 * Pruebas unitarias de la planilla en PDF (dominio/planilla.ts): que el PDF sea válido y que no
 * falle con datos atípicos.
 *
 * Qué prueba: backend/src/modules/solicitudes/dominio/planilla.ts.
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */

import { PDFDocument } from 'pdf-lib';
import { generarPlanilla } from '../dominio/planilla';

describe('CU-01 planilla de solicitud (RN-07)', () => {
  // Datos completos de ejemplo; cada prueba los modifica según el caso.
  const base = {
    solicitudId: '5a1c2e9b-7d41-4c1e-9a63-2f0b8f1d4c11',
    fecha: new Date('2026-10-01T14:00:00Z'),
    empresa: { nombre: 'Industrias Demo C.A.', rif: 'J-12345678-9' },
    empleado: {
      nombre: 'Ana Pérez Núñez',
      cedula: 'V-20111222',
      area: 'Operaciones',
      cargo: 'Analista',
    },
    tipo: { nombre: 'Anticipo de prestaciones sociales', baseLegal: 'Art. 144 LOTTT' },
    causal: 'SALUD',
    montoSolicitado: '1234567.89',
    montoAprobable: '750.00',
    moneda: 'VES',
  };

  it('genera un PDF válido de una página', async () => {
    const pdf = await generarPlanilla(base);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toContain(base.solicitudId);
  });

  it('no falla con caracteres fuera de WinAnsi ni sin datos del empleado', async () => {
    const pdf = await generarPlanilla({
      ...base,
      empleado: null,
      empresa: { nombre: 'Empresa 🚀 中文', rif: 'J-1' },
      causal: 'CAUSAL_DESCONOCIDA',
      tipo: { nombre: 'Otro', baseLegal: null },
    });
    expect(pdf.length).toBeGreaterThan(500);
  });
});
