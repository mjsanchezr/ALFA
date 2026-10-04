import {
  ServicioNotificacionesPg,
  type DependenciasServicio,
} from '../../src/modules/notificaciones/servicio';
import { COLA_CORREOS } from '../../src/modules/notificaciones/contrato';
import type { Pool } from 'pg';
import type { PgBoss } from 'pg-boss';
import type { BusDeEventos } from '../../src/shared/eventos/bus';

describe('ServicioNotificacionesPg (CU-04)', () => {
  let mockDb: { query: jest.Mock };
  let mockBoss: { send: jest.Mock };
  let mockBus: { suscribir: jest.Mock };
  let mockDeps: {
    empresas: {
      listarReglas: jest.Mock;
      obtenerUsuarioDeEmpleado: jest.Mock;
      listarUsuariosPorRol: jest.Mock;
    };
  };

  let servicio: ServicioNotificacionesPg;
  const suscripciones: Record<string, (evento: unknown) => Promise<void>> = {};

  beforeEach(() => {
    jest.clearAllMocks();

    mockDb = {
      query: jest.fn(),
    };

    mockBoss = {
      send: jest.fn(),
    };

    mockBus = {
      suscribir: jest.fn((evento: string, handler: (evento: unknown) => Promise<void>) => {
        suscripciones[evento] = handler;
      }),
    };

    mockDeps = {
      empresas: {
        listarReglas: jest.fn(),
        obtenerUsuarioDeEmpleado: jest.fn(),
        listarUsuariosPorRol: jest.fn(),
      },
    };

    // Casteo a DependenciasServicio para corregir la incompatibilidad de tipos ts(2345)
    servicio = new ServicioNotificacionesPg(
      mockDb as unknown as Pool,
      mockDeps as unknown as DependenciasServicio,
      mockBoss as unknown as PgBoss,
    );
  });

  it('debe registrar suscriptores para los 5 eventos esperados', () => {
    servicio.registrarSuscriptores(mockBus as unknown as BusDeEventos);

    expect(mockBus.suscribir).toHaveBeenCalledTimes(5);
    expect(mockBus.suscribir).toHaveBeenCalledWith('solicitud_en_revision', expect.any(Function));
    expect(mockBus.suscribir).toHaveBeenCalledWith('solicitud_aprobada', expect.any(Function));
    expect(mockBus.suscribir).toHaveBeenCalledWith('solicitud_rechazada', expect.any(Function));
    expect(mockBus.suscribir).toHaveBeenCalledWith('solicitud_cancelada', expect.any(Function));
    expect(mockBus.suscribir).toHaveBeenCalledWith('pago_confirmado', expect.any(Function));
  });

  it('debe procesar un evento para EMPLEADO_SOLICITANTE correctamente', async () => {
    servicio.registrarSuscriptores(mockBus as unknown as BusDeEventos);

    mockDeps.empresas.listarReglas.mockResolvedValue([{ rolDestinatario: 'EMPLEADO_SOLICITANTE' }]);
    mockDeps.empresas.obtenerUsuarioDeEmpleado.mockResolvedValue({
      id: 'usr-1',
      email: 'empleado@test.com',
    });
    mockDb.query.mockResolvedValue({
      rows: [{ id: 'notif-100' }],
    });
    mockBoss.send.mockResolvedValue('job-1');

    const eventoPayload = {
      empresa_id: 'emp-1',
      solicitud_id: 'sol-123',
      empleado_id: 'emp-usr-1',
    };

    await suscripciones['solicitud_aprobada'](eventoPayload);

    expect(mockDeps.empresas.listarReglas).toHaveBeenCalledWith('emp-1', 'solicitud_aprobada');
    expect(mockDeps.empresas.obtenerUsuarioDeEmpleado).toHaveBeenCalledWith('emp-1', 'emp-usr-1');
    expect(mockDb.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notificaciones'),
      expect.arrayContaining(['emp-1', 'usr-1', 'sol-123']),
    );
    expect(mockBoss.send).toHaveBeenCalledWith(COLA_CORREOS, {
      notificacionId: 'notif-100',
      para: 'empleado@test.com',
      asunto: 'Actualización de Solicitud ALFA',
      cuerpo: 'La solicitud sol-123 ha cambiado al estado: solicitud_aprobada.',
      evento: 'solicitud_aprobada',
    });
  });

  it('debe procesar un evento para roles administrativos (ej. ADMIN_RRHH)', async () => {
    servicio.registrarSuscriptores(mockBus as unknown as BusDeEventos);

    mockDeps.empresas.listarReglas.mockResolvedValue([{ rolDestinatario: 'ADMIN_RRHH' }]);
    mockDeps.empresas.listarUsuariosPorRol.mockResolvedValue([
      { id: 'usr-admin-1', email: 'admin1@test.com' },
      { id: 'usr-admin-2', email: 'admin2@test.com' },
    ]);
    mockDb.query.mockResolvedValue({
      rows: [{ id: 'notif-200' }],
    });
    mockBoss.send.mockResolvedValue('job-2');

    const eventoPayload = {
      empresa_id: 'emp-1',
      id: 'sol-456',
      empleado_id: 'emp-usr-2',
    };

    await suscripciones['solicitud_en_revision'](eventoPayload);

    expect(mockDeps.empresas.listarUsuariosPorRol).toHaveBeenCalledWith('emp-1', 'ADMIN_RRHH');
    expect(mockDb.query).toHaveBeenCalledTimes(2);
    expect(mockBoss.send).toHaveBeenCalledTimes(2);
  });

  it('no debe enviar notificaciones si EMPLEADO_SOLICITANTE no devuelve usuario', async () => {
    servicio.registrarSuscriptores(mockBus as unknown as BusDeEventos);

    mockDeps.empresas.listarReglas.mockResolvedValue([{ rolDestinatario: 'EMPLEADO_SOLICITANTE' }]);
    mockDeps.empresas.obtenerUsuarioDeEmpleado.mockResolvedValue(null);

    const eventoPayload = {
      empresa_id: 'emp-1',
      solicitud_id: 'sol-789',
      empleado_id: 'emp-usr-3',
    };

    await suscripciones['solicitud_rechazada'](eventoPayload);

    expect(mockDb.query).not.toHaveBeenCalled();
    expect(mockBoss.send).not.toHaveBeenCalled();
  });

  it('debe capturar y loguear errores sin lanzar excepciones no controladas', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    servicio.registrarSuscriptores(mockBus as unknown as BusDeEventos);

    mockDeps.empresas.listarReglas.mockRejectedValue(new Error('Error de conexión'));

    const eventoPayload = {
      empresa_id: 'emp-1',
      solicitud_id: 'sol-999',
      empleado_id: 'emp-usr-4',
    };

    await expect(suscripciones['pago_confirmado'](eventoPayload)).resolves.not.toThrow();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('[Notificaciones] Error procesando evento pago_confirmado:'),
      'Error de conexión',
    );

    consoleSpy.mockRestore();
  });
});
