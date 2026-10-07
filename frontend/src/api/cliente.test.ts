import { afterEach, vi } from 'vitest';
import { api, ErrorDeApi, sesion } from './cliente';

const respuesta = (cuerpo: unknown, estado = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status: estado });

afterEach(() => {
  vi.unstubAllGlobals();
  sesion.cerrar();
});

describe('cliente de la API', () => {
  it('antepone /api y envía el token si hay sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    sesion.guardarToken('abc');
    await api('/empleados', { method: 'POST', body: JSON.stringify({}) });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/empleados');
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer abc');
    expect((init.headers as Headers).get('Content-Type')).toBe('application/json');
  });

  it('convierte los errores al formato común', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(respuesta({ codigo: 'ACCESO_DENEGADO', mensaje: 'No' }, 403)),
    );
    await expect(api('/x')).rejects.toMatchObject({ estado: 403, codigo: 'ACCESO_DENEGADO' });
  });

  it('conserva los detalles del error para mostrar los campos inválidos', async () => {
    const detalles = [{ campo: 'cedula', mensaje: 'Cédula inválida' }];
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          respuesta({ codigo: 'VALIDACION', mensaje: 'Datos de entrada inválidos', detalles }, 400),
        ),
    );
    const error = await api('/empleados').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeApi);
    expect((error as ErrorDeApi).detalles).toEqual(detalles);
  });

  it('tolera errores sin cuerpo JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('texto', { status: 502 })));
    const error = await api('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeApi);
    expect((error as ErrorDeApi).codigo).toBe('ERROR_DESCONOCIDO');
  });

  it('devuelve undefined en 204', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(api('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('no envía Authorization sin sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta({}));
    vi.stubGlobal('fetch', fetchMock);
    await api('/salud');
    expect((fetchMock.mock.calls[0][1].headers as Headers).has('Authorization')).toBe(false);
  });
});
