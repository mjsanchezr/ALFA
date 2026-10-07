import type { Job } from 'pg-boss';
import { MAX_REINTENTOS_CORREO } from '@alfa/shared';
import {
  procesarCorreo,
  type ConsultorNotificacion,
  type DependenciasProcesarCorreo,
} from '../../src/worker';
import type { TrabajoCorreo } from '../../src/modules/notificaciones/contrato';

/** Trabajo de pg-boss mínimo para la prueba; `retryCount` = reintentos ya hechos. */
function trabajo(retryCount: number): Job<TrabajoCorreo> {
  return {
    id: 'job-1',
    name: 'correos',
    retryCount,
    data: {
      notificacionId: 'n1',
      para: 'ana@empresa.com',
      asunto: 'Solicitud aprobada',
      cuerpo: 'Tu solicitud fue aprobada.',
      evento: 'solicitud_aprobada',
    },
  } as Job<TrabajoCorreo>;
}

describe('procesarCorreo (CU-04 worker, RF-NOT-06 / RNF-10)', () => {
  let transporte: { sendMail: jest.Mock };
  let db: { query: jest.Mock };

  beforeEach(() => {
    transporte = { sendMail: jest.fn() };
    db = { query: jest.fn().mockResolvedValue({ rowCount: 1 }) };
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const deps = (): DependenciasProcesarCorreo => ({
    transporte: transporte as unknown as DependenciasProcesarCorreo['transporte'],
    db: db as unknown as ConsultorNotificacion,
    maxReintentos: MAX_REINTENTOS_CORREO,
  });

  it('envío exitoso: marca ENVIADO con fecha y no relanza', async () => {
    transporte.sendMail.mockResolvedValue({ messageId: 'x' });

    await expect(procesarCorreo(trabajo(0), deps())).resolves.toBeUndefined();

    expect(transporte.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ana@empresa.com',
        subject: 'Solicitud aprobada',
        text: 'Tu solicitud fue aprobada.',
      }),
    );
    expect(db.query).toHaveBeenCalledTimes(1);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain("estado_envio = 'ENVIADO'");
    expect(sql).toContain('fecha_envio = now()');
    expect(sql).toContain('intentos = intentos + 1');
    expect(params).toEqual(['n1']);
  });

  it('fallo con intentos restantes: incrementa intentos y relanza para que pg-boss reintente', async () => {
    const error = new Error('SMTP caído');
    transporte.sendMail.mockRejectedValue(error);

    // retryCount 0 → intento 1 de 3: quedan intentos.
    await expect(procesarCorreo(trabajo(0), deps())).rejects.toThrow('SMTP caído');

    expect(db.query).toHaveBeenCalledTimes(1);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain('intentos = intentos + 1');
    expect(sql).not.toContain('FALLIDO');
    expect(params).toEqual(['n1']);
  });

  it('fallo en el último intento: marca FALLIDO y no relanza (sigue visible en la app)', async () => {
    transporte.sendMail.mockRejectedValue(new Error('SMTP caído'));

    // retryCount = maxReintentos - 1 → es el último intento permitido.
    await expect(
      procesarCorreo(trabajo(MAX_REINTENTOS_CORREO - 1), deps()),
    ).resolves.toBeUndefined();

    expect(db.query).toHaveBeenCalledTimes(1);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain("estado_envio = 'FALLIDO'");
    expect(sql).toContain('intentos = intentos + 1');
    expect(params).toEqual(['n1']);
  });
});
