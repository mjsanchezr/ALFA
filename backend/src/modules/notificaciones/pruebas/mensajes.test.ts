/**
 * Suite unitaria de `construirMensaje` y `formatearMonto` (UC-04.1): formato de montos
 * venezolano, texto según destinatario y evento, y degradación cuando faltan datos.
 *
 * Qué prueba: shared/src/index.ts, backend/src/modules/notificaciones/dominio/mensajes.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import {
  EVENTOS_DOMINIO,
  PERFILES_EMPRESA,
  type Destinatario,
  type EventoDominio,
} from '@alfa/shared';
import { construirMensaje, formatearMonto, type DatosMensaje } from '../dominio/mensajes';

const base = (cambios: Partial<DatosMensaje> = {}): DatosMensaje => ({
  evento: 'solicitud_en_revision',
  destinatario: 'ADMIN_RRHH',
  perfil: 'GRANDE',
  moneda: 'VES',
  nombreEmpleado: 'Ana Pérez',
  montoSolicitado: '900.00',
  montoAprobable: '750.00',
  ...cambios,
});

const DESTINATARIOS: Destinatario[] = [
  'EMPLEADO_SOLICITANTE',
  'ADMIN_RRHH',
  'TESORERIA',
  'FINANZAS',
];

describe('CU-04 formato de montos', () => {
  it.each([
    ['1500.00', '1.500,00 VES'],
    ['0.50', '0,50 VES'],
    ['1234567.89', '1.234.567,89 VES'],
    ['750', '750,00 VES'],
    ['99.5', '99,50 VES'],
    ['1000000.00', '1.000.000,00 VES'],
    // Más de 15 cifras no pasaría por un número sin perder céntimos: se maneja como texto.
    ['123456789012.34', '123.456.789.012,34 VES'],
  ])('%s se muestra como %s', (monto, esperado) => {
    expect(formatearMonto(monto, 'VES')).toBe(esperado);
  });

  it('usa la moneda de la empresa', () => {
    expect(formatearMonto('10.00', 'USD')).toBe('10,00 USD');
  });

  it.each([null, undefined, '', 'abc', '-5.00', '1,5', '12.345', 'NaN'])(
    'un monto ausente o inválido (%s) no se muestra',
    (monto) => {
      expect(formatearMonto(monto, 'VES')).toBeNull();
    },
  );
});

describe('CU-04 textos de los avisos (UC-04.1)', () => {
  it('en revisión, para RRHH: nombre del empleado y montos solicitado y aprobable', () => {
    const m = construirMensaje(base());
    expect(m.titulo).toBe('Nueva solicitud lista para revisión');
    expect(m.mensaje).toContain('Ana Pérez solicitó 900,00 VES (aprobable 750,00 VES)');
  });

  it('aprobada: Tesorería recibe el aviso de pago por ejecutar', () => {
    const m = construirMensaje(base({ evento: 'solicitud_aprobada', destinatario: 'TESORERIA' }));
    expect(m.titulo).toBe('Solicitud aprobada: pago por ejecutar');
    expect(m.mensaje).toContain('Ana Pérez');
    expect(m.mensaje).toContain('750,00 VES');
    expect(m.mensaje).toContain('Tesorería');
  });

  it('aprobada: en una pyme el área de pago se llama Administración', () => {
    const pyme = base({ evento: 'solicitud_aprobada', destinatario: 'TESORERIA', perfil: 'PYME' });
    expect(construirMensaje(pyme).mensaje).toContain('Administración');
    expect(construirMensaje(pyme).mensaje).not.toContain('Tesorería');
    const finanzas = construirMensaje({ ...pyme, destinatario: 'FINANZAS' });
    expect(finanzas.mensaje).toContain('Administración');
  });

  it('aprobada: el empleado lee "tu solicitud" y quién pagará', () => {
    const m = construirMensaje(
      base({ evento: 'solicitud_aprobada', destinatario: 'EMPLEADO_SOLICITANTE', perfil: 'PYME' }),
    );
    expect(m.titulo).toBe('Tu solicitud fue aprobada');
    expect(m.mensaje).toContain('Tu solicitud por 750,00 VES fue aprobada');
    expect(m.mensaje).toContain('Administración');
    expect(m.mensaje).not.toContain('Ana Pérez');
  });

  it('rechazada: el empleado ve el motivo', () => {
    const m = construirMensaje(
      base({
        evento: 'solicitud_rechazada',
        destinatario: 'EMPLEADO_SOLICITANTE',
        motivo: 'El presupuesto está ilegible.',
      }),
    );
    expect(m.titulo).toBe('Tu solicitud fue rechazada');
    expect(m.mensaje).toContain('Motivo: El presupuesto está ilegible.');
    expect(m.mensaje).toContain('900,00 VES');
  });

  it('rechazada sin motivo no deja una frase vacía', () => {
    const m = construirMensaje(
      base({ evento: 'solicitud_rechazada', destinatario: 'EMPLEADO_SOLICITANTE', motivo: '  ' }),
    );
    expect(m.mensaje).not.toContain('Motivo');
  });

  it('cancelada: RRHH ve quién canceló; el empleado, su propia cancelación', () => {
    const rrhh = construirMensaje(base({ evento: 'solicitud_cancelada' }));
    expect(rrhh.titulo).toBe('Solicitud cancelada por el empleado');
    expect(rrhh.mensaje).toContain('Ana Pérez canceló su solicitud por 900,00 VES');
    const empleado = construirMensaje(
      base({ evento: 'solicitud_cancelada', destinatario: 'EMPLEADO_SOLICITANTE' }),
    );
    expect(empleado.titulo).toBe('Cancelaste tu solicitud');
  });

  it('pago confirmado: Finanzas ve el pago y el empleado, que recibió su anticipo', () => {
    const finanzas = construirMensaje(
      base({ evento: 'pago_confirmado', destinatario: 'FINANZAS', perfil: 'PYME' }),
    );
    expect(finanzas.titulo).toBe('Pago confirmado');
    expect(finanzas.mensaje).toContain('750,00 VES');
    expect(finanzas.mensaje).toContain('Ana Pérez');
    const empleado = construirMensaje(
      base({ evento: 'pago_confirmado', destinatario: 'EMPLEADO_SOLICITANTE' }),
    );
    expect(empleado.titulo).toBe('Recibiste tu anticipo');
    expect(empleado.mensaje).toContain('750,00 VES');
  });

  it('el pago usa lo solicitado cuando aún no hay monto aprobable', () => {
    const m = construirMensaje(
      base({ evento: 'pago_confirmado', destinatario: 'FINANZAS', montoAprobable: null }),
    );
    expect(m.mensaje).toContain('900,00 VES');
  });

  it('en revisión para el empleado (regla personalizada) no menciona a otra persona', () => {
    const m = construirMensaje(base({ destinatario: 'EMPLEADO_SOLICITANTE' }));
    expect(m.titulo).toBe('Tu solicitud está en revisión');
    expect(m.mensaje).not.toContain('Ana Pérez');
  });

  it('el texto del empleado y el del personal son distintos en todos los eventos', () => {
    for (const evento of EVENTOS_DOMINIO) {
      for (const perfil of PERFILES_EMPRESA) {
        const empleado = construirMensaje(
          base({
            evento,
            perfil,
            destinatario: 'EMPLEADO_SOLICITANTE',
            motivo: 'Falta un soporte',
          }),
        );
        const personal = construirMensaje(
          base({ evento, perfil, destinatario: 'ADMIN_RRHH', motivo: 'Falta un soporte' }),
        );
        expect(empleado.titulo).not.toBe(personal.titulo);
        expect(empleado.mensaje).not.toBe(personal.mensaje);
      }
    }
  });
});

describe('CU-04 degradación con datos faltantes', () => {
  const sinDatos = { nombreEmpleado: null, montoSolicitado: null, montoAprobable: null };

  it.each(EVENTOS_DOMINIO.flatMap((e) => DESTINATARIOS.map((d) => [e, d] as const)))(
    '%s para %s sin nombre ni montos no muestra null, undefined ni NaN',
    (evento: EventoDominio, destinatario: Destinatario) => {
      const m = construirMensaje(base({ evento, destinatario, ...sinDatos, motivo: undefined }));
      for (const texto of [m.titulo, m.mensaje]) {
        expect(texto).not.toMatch(/null|undefined|NaN/);
        expect(texto.trim().length).toBeGreaterThan(10);
        expect(texto).not.toMatch(/\s{2,}| \./);
      }
      expect(m.titulo.length).toBeLessThanOrEqual(200);
    },
  );

  it('sin nombre, el personal lee "un empleado"', () => {
    const m = construirMensaje(base({ nombreEmpleado: undefined, montoAprobable: null }));
    expect(m.mensaje).toContain('Un empleado solicitó 900,00 VES');
  });

  it('un monto inválido se omite en vez de mostrarse roto', () => {
    const m = construirMensaje(base({ montoSolicitado: 'abc', montoAprobable: 'NaN' }));
    expect(m.mensaje).not.toMatch(/NaN|abc|VES/);
  });
});
