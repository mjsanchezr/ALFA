// Pruebas de la autenticación en la web: ingresar, salir, credenciales inválidas, recuperar y restablecer la clave.
// Qué prueba: frontend/src/App.tsx, frontend/src/modules/empresas/api.ts.
// Se monta toda la App con un router en memoria y se simula la API reemplazando fetch.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import { App } from '../../../App';
import { cerrarSesion, usuarioEnSesion } from '../api';

// Usuario de ejemplo que devuelve el login simulado (rol ADMIN_RRHH, de una empresa de prueba).
const USUARIO = {
  id: 'u1',
  empresaId: 'e1',
  empleadoId: null,
  email: 'rrhh@industrias.demo',
  rol: 'ADMIN_RRHH',
  activo: true,
};

/** Crea una respuesta HTTP falsa con cuerpo JSON (o vacía si el cuerpo es null). */
const respuesta = (cuerpo: unknown, estado = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status: estado });

/** Monta la aplicación completa en la ruta indicada, sin necesidad de un servidor real. */
function renderizar(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
}

// Tras cada prueba se restaura fetch y se borra la sesión para que las pruebas no se afecten entre sí.
afterEach(() => {
  vi.unstubAllGlobals();
  cerrarSesion();
});

describe('CU-02 autenticación en la web', () => {
  it('inicia sesión, guarda el usuario y muestra quién está conectado', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/login') {
        return respuesta({ token: 'jwt', expiraEn: 3600, usuario: USUARIO });
      }
      // Al entrar, RRHH abre su bandeja: la API responde una lista vacía.
      if (url.startsWith('/api/solicitudes')) {
        return respuesta({ datos: [], pagina: 1, tamanoPagina: 20, total: 0 });
      }
      return respuesta({ estado: 'ok' });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderizar('/ingresar');

    await userEvent.type(screen.getByLabelText('Correo'), USUARIO.email);
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Alfa2026!');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() => expect(usuarioEnSesion()).toMatchObject({ email: USUARIO.email }));
    expect(await screen.findByText(/Administrador de RRHH/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Salir' }));
    expect(usuarioEnSesion()).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('muestra el error de credenciales inválidas', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          respuesta({ codigo: 'NO_AUTENTICADO', mensaje: 'Correo o contraseña incorrectos' }, 401),
        ),
    );
    renderizar('/ingresar');
    await userEvent.type(screen.getByLabelText('Correo'), 'x@y.demo');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'mala');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
  });

  it('solicita el enlace de recuperación sin revelar si el correo existe', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 202 })));
    renderizar('/recuperar-clave');
    await userEvent.type(screen.getByLabelText('Correo'), 'alguien@y.demo');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByText(/Si el correo está registrado/)).toBeInTheDocument();
  });

  it('restablece la clave con el token del enlace', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderizar('/restablecer-clave?token=abc');
    await userEvent.type(screen.getByLabelText(/Contraseña \(mínimo/), 'NuevaClave1');
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'NuevaClave1');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText(/Contraseña actualizada/)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      token: 'abc',
      clave: 'NuevaClave1',
    });
  });

  it('avisa si las contraseñas no coinciden y si falta el token', async () => {
    renderizar('/restablecer-clave?token=abc');
    await userEvent.type(screen.getByLabelText(/Contraseña \(mínimo/), 'NuevaClave1');
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'OtraClave22');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(screen.getByRole('alert')).toHaveTextContent('no coinciden');
  });

  it('sin token muestra enlace inválido', () => {
    renderizar('/restablecer-clave');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Enlace inválido');
  });
});
