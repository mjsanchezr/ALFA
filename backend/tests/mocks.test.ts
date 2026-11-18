/**
 * Suite de los servicios simulados (mocks) de los módulos, definidos en el Sprint 0: saldos de la
 * sección 15.1, reglas de notificación por perfil y eventos recibidos. Sirve de contrato de datos.
 */
import { DESTINATARIOS_POR_DEFECTO, ETIQUETA_ROL } from '@alfa/shared';
import { crearDependencias } from '../src/dependencias';
import { ServicioNotificacionesMock } from '../src/modules/notificaciones';
import { ServicioEmpresasMock } from '../src/modules/empresas';
import { ServicioEmpleadosMock } from '../src/modules/empleados';
import { ServicioSolicitudesMock } from '../src/modules/solicitudes';
import { IDS, REGLAS_NOTIFICACION } from '../src/shared/mocks/datos-fijos';

describe('mocks de los módulos (contratos del Sprint 0)', () => {
  // CU-01, CU-02 y CU-03 ya usan su implementación real en dependencias.ts; aquí se prueban sus mocks.
  const deps = crearDependencias({
    empresas: new ServicioEmpresasMock(),
    empleados: new ServicioEmpleadosMock(),
    solicitudes: new ServicioSolicitudesMock(),
    notificaciones: new ServicioNotificacionesMock(),
  });

  describe('CU-03 saldos: datos de los casos de prueba de la sección 15.1', () => {
    it.each([
      ['sin anticipos', IDS.empleadoSinAnticipos, '750.00'],
      ['anticipo previo pagado de 300,00', IDS.empleadoConPagoPrevio, '450.00'],
      ['tope ya consumido', IDS.empleadoSinSaldo, '0.00'],
    ])('empleado %s → disponible %s', async (_caso, empleadoId, disponible) => {
      const saldo = await deps.empleados.obtenerSaldo(
        IDS.empresaGrande,
        empleadoId,
        IDS.tipoPrestacionesGrande,
      );
      expect(saldo?.garantiaAcumulada).toBe('1000.00');
      expect(saldo?.tope).toBe('750.00');
      expect(saldo?.montoDisponible).toBe(disponible);
    });

    it('no entrega el saldo de un empleado de otra empresa (RN-13)', async () => {
      const saldo = await deps.empleados.obtenerSaldo(
        IDS.empresaPyme,
        IDS.empleadoSinAnticipos,
        IDS.tipoPrestacionesGrande,
      );
      expect(saldo).toBeNull();
    });

    it('recalcularSaldo devuelve el saldo con fecha nueva y falla sin saldo', async () => {
      const s = await deps.empleados.recalcularSaldo(
        IDS.empresaGrande,
        IDS.empleadoSinAnticipos,
        IDS.tipoPrestacionesGrande,
      );
      expect(s.montoDisponible).toBe('750.00');
      await expect(
        deps.empleados.recalcularSaldo(IDS.empresaGrande, 'no-existe', IDS.tipoPrestacionesGrande),
      ).rejects.toThrow();
    });
  });

  describe('CU-02 empresas', () => {
    it('el tipo prestaciones viene precargado con causales del Art. 144 y soportes de RN-07', async () => {
      const tipo = await deps.empresas.obtenerTipoAnticipo(
        IDS.empresaGrande,
        IDS.tipoPrestacionesGrande,
      );
      expect(tipo?.codigo).toBe('PRESTACIONES');
      expect(tipo?.topePorcentaje).toBe('75.00');
      expect(tipo?.causalesPermitidas).toEqual([
        'VIVIENDA',
        'LIBERACION_HIPOTECA',
        'EDUCACION',
        'SALUD',
      ]);
      expect(tipo?.soportesRequeridos).toEqual(['PLANILLA', 'PRESUPUESTO']);
    });

    it('no entrega tipos de otra empresa', async () => {
      expect(
        await deps.empresas.obtenerTipoAnticipo(IDS.empresaPyme, IDS.tipoPrestacionesGrande),
      ).toBeNull();
    });

    it('lista los tipos de anticipo de la empresa y ninguno de otra', async () => {
      const tipos = await deps.empresas.listarTiposAnticipo(IDS.empresaGrande);
      expect(tipos.map((t) => t.id)).toEqual([IDS.tipoPrestacionesGrande]);
      expect(await deps.empresas.listarTiposAnticipo('no-existe')).toEqual([]);
    });

    it('lista usuarios por rol, reglas por evento y registra auditoría', async () => {
      const empresas = deps.empresas as ServicioEmpresasMock;
      expect(
        (await empresas.listarUsuariosPorRol(IDS.empresaGrande, 'TESORERIA'))[0].email,
      ).toMatch(/tesoreria/);
      expect(await empresas.obtenerEmpresa(IDS.empresaPyme)).toMatchObject({ perfil: 'PYME' });
      expect(
        await empresas.obtenerUsuarioDeEmpleado(IDS.empresaGrande, IDS.empleadoSinAnticipos),
      ).not.toBeNull();
      expect(await empresas.tieneConsentimiento()).toBe(true);
      const reglas = await empresas.listarReglas(IDS.empresaGrande, 'solicitud_aprobada');
      expect(new Set(reglas.map((r) => r.rolDestinatario))).toEqual(
        new Set(['TESORERIA', 'FINANZAS', 'EMPLEADO_SOLICITANTE']),
      );
      await empresas.registrarAuditoria({
        empresaId: IDS.empresaGrande,
        usuarioId: null,
        accion: 'LOGIN',
        entidad: 'usuario',
      });
      expect(empresas.auditoria).toHaveLength(1);
    });
  });

  describe('CU-04 destinatarios por defecto (RN-10, tabla de CU-04)', () => {
    it('aprobación: Tesorería, Finanzas y empleado; en pyme se llaman Administración y Gerencia', () => {
      expect(DESTINATARIOS_POR_DEFECTO.GRANDE.solicitud_aprobada).toEqual([
        'TESORERIA',
        'FINANZAS',
        'EMPLEADO_SOLICITANTE',
      ]);
      expect(ETIQUETA_ROL.PYME.TESORERIA).toBe('Administración');
      expect(ETIQUETA_ROL.PYME.FINANZAS).toBe('Gerencia');
    });

    it('pago confirmado: Finanzas y empleado', () => {
      expect(DESTINATARIOS_POR_DEFECTO.PYME.pago_confirmado).toEqual([
        'FINANZAS',
        'EMPLEADO_SOLICITANTE',
      ]);
    });

    it('cada evento tiene al menos un destinatario por canal (UC-02.2 flujo 2a)', () => {
      expect(REGLAS_NOTIFICACION.length).toBeGreaterThan(0);
      for (const perfil of ['GRANDE', 'PYME'] as const) {
        for (const destinatarios of Object.values(DESTINATARIOS_POR_DEFECTO[perfil])) {
          expect(destinatarios.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('bus de eventos CU-01 → CU-04', () => {
    it('los eventos publicados por Solicitudes llegan a Notificaciones', async () => {
      const notificaciones = deps.notificaciones as ServicioNotificacionesMock;
      await deps.bus.publicar({
        evento: 'solicitud_en_revision',
        empresaId: IDS.empresaGrande,
        solicitudId: 's1',
        empleadoId: IDS.empleadoSinAnticipos,
        ocurridoEn: new Date().toISOString(),
      });
      expect(notificaciones.recibidos.map((e) => e.evento)).toEqual(['solicitud_en_revision']);
    });
  });

  describe('CU-01 montos', () => {
    it('entrega pagado y comprometido por empleado', async () => {
      expect(
        await deps.solicitudes.montosPorEmpleado(
          IDS.empresaGrande,
          IDS.empleadoConPagoPrevio,
          IDS.tipoPrestacionesGrande,
        ),
      ).toEqual({ pagado: '300.00', comprometido: '0.00' });
      expect(await deps.solicitudes.montosPorEmpleado(IDS.empresaGrande, 'otro', 'otro')).toEqual({
        pagado: '0.00',
        comprometido: '0.00',
      });
      expect(await deps.solicitudes.obtenerSolicitud(IDS.empresaGrande, 'no-existe')).toBeNull();
      const resumen = await deps.solicitudes.resumenPorEstadoYTipo(IDS.empresaGrande);
      expect(resumen.porEstado.map((f) => f.estado)).toContain('PAGADA');
      expect(resumen.porTipo[0]).toMatchObject({
        tipoId: IDS.tipoPrestacionesGrande,
        monto: '3300.00',
      });
    });
  });
});
