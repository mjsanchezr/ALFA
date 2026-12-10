// Pruebas del cliente HTTP (api): token en los encabezados, errores con formato { codigo, mensaje }, 204 y cierre de sesión ante un 401.
// Qué prueba: frontend/src/shared/api/cliente.ts.
import { afterEach, vi } from 'vitest';
import { api, CLAVE_USUARIO, ErrorDeApi, EVENTO_SESION, sesion } from '../api/cliente';

/** Crea una respuesta HTTP falsa con cuerpo JSON (o vacía si el cuerpo es null). */
const respuesta = (cuerpo: unknown, estado = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status: estado });

// Tras cada prueba se restaura fetch y se borra el token.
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

describe('sesión vencida o revocada (401)', () => {
  // Respuesta típica de la API cuando el token venció o fue revocado.
  const noAutenticado = () =>
    respuesta({ codigo: 'NO_AUTENTICADO', mensaje: 'Token inválido o expirado' }, 401);

  it('con token, un 401 cierra la sesión y avisa a la interfaz', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(noAutenticado()));
    sesion.guardarToken('vencido');
    sessionStorage.setItem(CLAVE_USUARIO, '{"id":"u1"}');
    const aviso = vi.fn();
    window.addEventListener(EVENTO_SESION, aviso);
    try {
      await expect(api('/empleados')).rejects.toMatchObject({ estado: 401 });
    } finally {
      window.removeEventListener(EVENTO_SESION, aviso);
    }
    expect(sesion.obtenerToken()).toBeNull();
    expect(sessionStorage.getItem(CLAVE_USUARIO)).toBeNull();
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it('en /auth/login un 401 son credenciales incorrectas: no toca la sesión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(noAutenticado()));
    sesion.guardarToken('abc');
    const aviso = vi.fn();
    window.addEventListener(EVENTO_SESION, aviso);
    try {
      await expect(api('/auth/login', { method: 'POST' })).rejects.toMatchObject({ estado: 401 });
    } finally {
      window.removeEventListener(EVENTO_SESION, aviso);
    }
    expect(sesion.obtenerToken()).toBe('abc');
    expect(aviso).not.toHaveBeenCalled();
  });

  it('sin token no emite el evento de sesión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(noAutenticado()));
    const aviso = vi.fn();
    window.addEventListener(EVENTO_SESION, aviso);
    try {
      await expect(api('/auth/yo')).rejects.toMatchObject({ estado: 401 });
    } finally {
      window.removeEventListener(EVENTO_SESION, aviso);
    }
    expect(aviso).not.toHaveBeenCalled();
  });
});
