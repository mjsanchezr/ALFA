// Pruebas de la sección de usuarios de la empresa: listado con etiquetas de pyme, alta, cambio de rol y de estado.
// Qué prueba: frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx.
// Se monta solo el componente UsuariosEmpresa, sin router.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, vi } from 'vitest';
import { UsuariosEmpresa } from '../paginas/UsuariosEmpresa';

/** Crea una respuesta HTTP falsa con cuerpo JSON. */
const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

/** Arma un usuario de ejemplo; solo los EMPLEADO tienen empleadoId. */
const usuario = (id: string, email: string, rol: string, activo = true) => ({
  id,
  empresaId: 'e1',
  empleadoId: rol === 'EMPLEADO' ? 'emp1' : null,
  email,
  rol,
  activo,
});

// Se restaura fetch al terminar cada prueba.
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CU-02 usuarios de la empresa', () => {
  /** Simula la API con la función dada y monta el componente (empresa e1, perfil pyme, usuario actual "yo"). */
  function montar(respuestas: (url: string, init?: RequestInit) => Response) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => respuestas(url, init));
    vi.stubGlobal('fetch', fetchMock);
    render(<UsuariosEmpresa empresaId="e1" perfil="PYME" usuarioActualId="yo" />);
    return fetchMock;
  }

  it('lista usuarios con las etiquetas de pyme y crea uno nuevo', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'POST'
        ? json(usuario('n1', 'nuevo@pyme.demo', 'TESORERIA'), 201)
        : json({
            datos: [usuario('yo', 'rrhh@pyme.demo', 'ADMIN_RRHH')],
            pagina: 1,
            tamanoPagina: 50,
            total: 1,
          }),
    );
    expect(await screen.findByText('rrhh@pyme.demo')).toBeInTheDocument();
    // En pyme, TESORERIA se muestra como Administración (D-05).
    expect(screen.getByRole('option', { name: 'Administración' })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Correo'), 'nuevo@pyme.demo');
    await userEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findByText(/nuevo@pyme.demo recibirá un correo/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      email: 'nuevo@pyme.demo',
      rol: 'TESORERIA',
    });
  });

  it('pide el empleado cuando el rol es Empleado', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'POST'
        ? json(usuario('n2', 'ana@pyme.demo', 'EMPLEADO'), 201)
        : json({ datos: [], pagina: 1, tamanoPagina: 50, total: 0 }),
    );
    await userEvent.selectOptions(screen.getByLabelText('Rol'), 'EMPLEADO');
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@pyme.demo');
    await userEvent.type(screen.getByLabelText(/Id del empleado/), 'emp1');
    await userEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
    );
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      email: 'ana@pyme.demo',
      rol: 'EMPLEADO',
      empleadoId: 'emp1',
    });
  });

  it('desactiva a otro usuario y muestra el error si es el último RRHH', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'PUT'
        ? json(
            {
              codigo: 'ULTIMO_ADMIN_RRHH',
              mensaje: 'La empresa debe conservar al menos un Administrador de RRHH activo',
            },
            409,
          )
        : json({
            datos: [
              usuario('yo', 'yo@pyme.demo', 'ADMIN_RRHH'),
              usuario('otro', 'otro@pyme.demo', 'ADMIN_RRHH'),
            ],
            pagina: 1,
            tamanoPagina: 50,
            total: 2,
          }),
    );
    const fila = (await screen.findByText('otro@pyme.demo')).closest('tr')!;
    // A uno mismo no se le ofrece desactivarse.
    const propia = screen.getByText('yo@pyme.demo').closest('tr')!;
    expect(within(propia).queryByRole('button')).toBeNull();

    await userEvent.click(within(fila).getByRole('button', { name: 'Desactivar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('al menos un Administrador');
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(put[0]).toBe('/api/empresas/e1/usuarios/otro');
    expect(JSON.parse(put[1]!.body as string)).toEqual({ activo: false });
  });
});
