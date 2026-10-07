import type { Pool } from 'pg';
import type { EventoSolicitud } from '@alfa/shared';
import {
  ServicioNotificacionesPg,
  type DependenciasNotificaciones,
  type Encolador,
} from '../../src/modules/notificaciones/servicio';
import { COLA_CORREOS } from '../../src/modules/notificaciones/contrato';
import type { BusDeEventos } from '../../src/shared/eventos/bus';

type Manejador = (evento: EventoSolicitud) => Promise<void>;

describe('ServicioNotificacionesPg (CU-04)', () => {
  let db: { query: jest.Mock };
  let boss: { send: jest.Mock };
  let empresas: {
    listarReglas: jest.Mock;
    listarUsuariosPorRol: jest.Mock;
    obtenerUsuarioDeEmpleado: jest.Mock;
    obtenerEmpresa: jest.Mock;
  };
  let servicio: ServicioNotificacionesPg;
  const handlers: Record<string, Manejador> = {};

  const bus = {
    suscribir: jest.fn((evento: string, h: Manejador) => {
      handlers[evento] = h;
    }),
  } as unknown as BusDeEventos;

  const evento = (over: Partial<EventoSolicitud> = {}): EventoSolicitud => ({
    evento: 'solicitud_aprobada',
    empresaId: 'emp-1',
    solicitudId: 'sol-123',
    empleadoId: 'emp-usr-1',
    ocurridoEn: new Date().toISOString(),
    ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'notif-100' }] }) };
    boss = { send: jest.fn().mockResolvedValue('job-1') };
    empresas = {
      listarReglas: jest.fn().mockResolvedValue([]),
      listarUsuariosPorRol: jest.fn().mockResolvedValue([]),
      obtenerUsuarioDeEmpleado: jest.fn().mockResolvedValue(null),
      obtenerEmpresa: jest.fn().mockResolvedValue({ perfil: 'GRANDE' }),
    };
    servicio = new ServicioNotificacionesPg(
      db as unknown as Pool,
      { empresas } as unknown as DependenciasNotificaciones,
      boss as unknown as Encolador,
    );
    servicio.registrarSuscriptores(bus);
  });

  it('se suscribe a los cinco eventos de CU-01', () => {
    expect(bus.suscribir).toHaveBeenCalledTimes(5);
    for (const e of [
      'solicitud_en_revision',
      'solicitud_aprobada',
      'solicitud_rechazada',
      'solicitud_cancelada',
      'pago_confirmado',
    ]) {
      expect(bus.suscribir).toHaveBeenCalledWith(e, expect.any(Function));
    }
  });

  it('crea el aviso del empleado solicitante y encola el correo', async () => {
    empresas.listarReglas.mockResolvedValue([
      { rolDestinatario: 'EMPLEADO_SOLICITANTE', canal: 'CORREO' },
    ]);
    empresas.obtenerUsuarioDeEmpleado.mockResolvedValue({
      id: 'usr-1',
      email: 'empleado@test.com',
    });

    await handlers['solicitud_aprobada'](evento());

    expect(empresas.listarReglas).toHaveBeenCalledWith('emp-1', 'solicitud_aprobada');
    expect(empresas.obtenerUsuarioDeEmpleado).toHaveBeenCalledWith('emp-1', 'emp-usr-1');
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notificacion'),
      expect.arrayContaining(['emp-1', 'usr-1', 'sol-123', 'solicitud_aprobada', 'CORREO']),
    );
    expect(boss.send).toHaveBeenCalledWith(COLA_CORREOS, {
      notificacionId: 'notif-100',
      para: 'empleado@test.com',
      asunto: 'Solicitud aprobada',
      cuerpo: expect.stringContaining('aprobada'),
      evento: 'solicitud_aprobada',
    });
  });

  it('sin reglas, usa los destinatarios por defecto según el perfil (RN-10)', async () => {
    empresas.listarReglas.mockResolvedValue([]);
    empresas.obtenerEmpresa.mockResolvedValue({ perfil: 'GRANDE' });
    empresas.listarUsuariosPorRol.mockResolvedValue([{ id: 'rrhh-1', email: 'rrhh@test.com' }]);

    await handlers['solicitud_en_revision'](evento({ evento: 'solicitud_en_revision' }));

    expect(empresas.listarUsuariosPorRol).toHaveBeenCalledWith('emp-1', 'ADMIN_RRHH');
    // Un destinatario por los dos canales (CORREO y APP) → dos avisos, un correo.
    expect(db.query).toHaveBeenCalledTimes(2);
    expect(boss.send).toHaveBeenCalledTimes(1);
  });

  it('el rechazo incluye el motivo en el mensaje', async () => {
    empresas.listarReglas.mockResolvedValue([
      { rolDestinatario: 'EMPLEADO_SOLICITANTE', canal: 'APP' },
    ]);
    empresas.obtenerUsuarioDeEmpleado.mockResolvedValue({ id: 'usr-1', email: 'e@test.com' });

    await handlers['solicitud_rechazada'](
      evento({ evento: 'solicitud_rechazada', motivo: 'Presupuesto ilegible' }),
    );

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notificacion'),
      expect.arrayContaining([expect.stringContaining('Presupuesto ilegible')]),
    );
    // El canal APP no encola correo.
    expect(boss.send).not.toHaveBeenCalled();
  });

  it('no inserta nada si el destinatario no tiene usuario', async () => {
    empresas.listarReglas.mockResolvedValue([
      { rolDestinatario: 'EMPLEADO_SOLICITANTE', canal: 'CORREO' },
    ]);
    empresas.obtenerUsuarioDeEmpleado.mockResolvedValue(null);

    await handlers['solicitud_rechazada'](evento({ evento: 'solicitud_rechazada' }));

    expect(db.query).not.toHaveBeenCalled();
    expect(boss.send).not.toHaveBeenCalled();
  });

  it('captura y registra los errores sin propagarlos (RNF-10)', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    empresas.listarReglas.mockRejectedValue(new Error('Error de conexión'));

    await expect(
      handlers['pago_confirmado'](evento({ evento: 'pago_confirmado' })),
    ).resolves.not.toThrow();
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('[Notificaciones] Error procesando evento pago_confirmado:'),
      'Error de conexión',
    );
    spy.mockRestore();
  });

  it('listarPorUsuario devuelve datos, total y no leídas', async () => {
    db.query
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'n1',
            usuario_id: 'u1',
            solicitud_id: 's1',
            evento: 'solicitud_aprobada',
            canal: 'APP',
            titulo: 'Solicitud aprobada',
            mensaje: 'ok',
            estado_envio: 'ENVIADO',
            leida: false,
            fecha_creacion: new Date('2026-10-01T12:00:00Z'),
            total: '1',
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ no_leidas: 1 }] });

    const r = await servicio.listarPorUsuario({
      empresaId: 'emp-1',
      usuarioId: 'u1',
      pagina: 1,
      tamanoPagina: 20,
      offset: 0,
    });

    expect(r.total).toBe(1);
    expect(r.noLeidas).toBe(1);
    expect(r.datos[0]).toMatchObject({ id: 'n1', canal: 'APP', fechaCreacion: expect.any(String) });
  });

  it('marcarComoLeida lanza 404 si el aviso no es del usuario', async () => {
    db.query.mockResolvedValue({ rows: [] });
    await expect(
      servicio.marcarComoLeida({ id: 'n1', empresaId: 'emp-1', usuarioId: 'u1' }),
    ).rejects.toThrow('Notificación no encontrada');
  });
});
