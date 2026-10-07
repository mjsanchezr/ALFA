import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import type { Usuario } from '@alfa/shared';
import { App } from '../../App';
import { cerrarSesion } from '../../api/auth';

const EMPRESA = {
  id: 'e1',
  nombre: 'Industrias Demo C.A.',
  rif: 'J-12345678-9',
  perfil: 'GRANDE',
  moneda: 'VES',
  activa: true,
};

const PRESTACIONES = {
  id: 't1',
  empresaId: 'e1',
  codigo: 'PRESTACIONES',
  nombre: 'Anticipo de prestaciones sociales',
  baseLegal: 'Art. 144 LOTTT',
  topePorcentaje: '75.00',
  topeMonto: null,
  causalesPermitidas: ['VIVIENDA'],
  soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
  activo: true,
};

const json = (cuerpo: unknown, estado = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status: estado });

export function iniciarComo(usuario: Partial<Usuario>) {
  sessionStorage.setItem('alfa.token', 'jwt');
  sessionStorage.setItem(
    'alfa.usuario',
    JSON.stringify({ id: 'u1', empleadoId: null, activo: true, email: 'x@demo', ...usuario }),
  );
}

const renderizar = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  cerrarSesion();
});

describe('CU-02 pantalla de empresas', () => {
  it('sin sesión lleva al inicio de sesión', () => {
    renderizar('/empresas');
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('el administrador de la plataforma lista y registra empresas', async () => {
    iniciarComo({ rol: 'ADMIN_PLATAFORMA', empresaId: null });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/empresas?')) {
        return json({ datos: [EMPRESA], pagina: 1, tamanoPagina: 20, total: 1 });
      }
      if (url === '/api/empresas' && init?.method === 'POST') {
        return json({ ...EMPRESA, id: 'e2', nombre: 'Nueva C.A.' }, 201);
      }
      return json({ estado: 'ok' });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderizar('/empresas');

    expect(await screen.findByText('Industrias Demo C.A.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Nueva C.A.');
    await userEvent.type(screen.getByLabelText('RIF'), 'J-11111111-1');
    await userEvent.selectOptions(screen.getByLabelText('Perfil'), 'PYME');
    await userEvent.type(
      screen.getByLabelText('Correo del primer Administrador de RRHH'),
      'rrhh@nueva.demo',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Registrar' }));

    expect(await screen.findByText(/Nueva C.A. registrada/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      nombre: 'Nueva C.A.',
      rif: 'J-11111111-1',
      perfil: 'PYME',
      adminRrhh: { email: 'rrhh@nueva.demo' },
    });
  });

  it('muestra el error del servidor (RIF duplicado)', async () => {
    iniciarComo({ rol: 'ADMIN_PLATAFORMA', empresaId: null });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? json({ codigo: 'DUPLICADO', mensaje: 'Ya existe una empresa con ese RIF' }, 409)
          : url.startsWith('/api/empresas')
            ? json({ datos: [], pagina: 1, tamanoPagina: 20, total: 0 })
            : json({ estado: 'ok' }),
      ),
    );
    renderizar('/empresas');
    await userEvent.type(screen.getByLabelText('Nombre'), 'X');
    await userEvent.type(screen.getByLabelText('RIF'), 'J-12345678-9');
    await userEvent.type(
      screen.getByLabelText('Correo del primer Administrador de RRHH'),
      'a@b.demo',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una empresa con ese RIF');
  });

  it('RRHH ve su empresa y activa la jornada extendida con tope', async () => {
    iniciarComo({ rol: 'ADMIN_RRHH', empresaId: 'e1' });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/empresas/e1') return json(EMPRESA);
      if (url.startsWith('/api/empresas/e1/usuarios')) {
        return json({ datos: [], pagina: 1, tamanoPagina: 50, total: 0 });
      }
      if (url === '/api/empresas/e1/tipos-anticipo' && init?.method === 'PUT') {
        return json([
          PRESTACIONES,
          {
            ...PRESTACIONES,
            id: 't2',
            codigo: 'JORNADA_EXTENDIDA',
            nombre: 'Reembolso por jornada extendida',
            topePorcentaje: null,
            topeMonto: '150.00',
            soportesRequeridos: ['FACTURA'],
          },
        ]);
      }
      if (url === '/api/empresas/e1/tipos-anticipo') return json([PRESTACIONES]);
      return json({ estado: 'ok' });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderizar('/empresas');

    expect(
      await screen.findByRole('heading', { name: 'Industrias Demo C.A.' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('75.00% de la garantía')).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText(/jornada extendida/));
    await userEvent.type(screen.getByLabelText(/Tope por reembolso/), '150.00');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar configuración' }));

    await waitFor(() => expect(screen.getByText('Configuración guardada')).toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(JSON.parse(put[1]!.body as string)).toEqual([
      { codigo: 'PRESTACIONES', activo: true },
      { codigo: 'JORNADA_EXTENDIDA', activo: true, topeMonto: '150.00' },
    ]);
  });

  it('otros roles no administran empresas', () => {
    iniciarComo({ rol: 'TESORERIA', empresaId: 'e1' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ estado: 'ok' })));
    renderizar('/empresas');
    expect(screen.getByText(/Esta sección es para el Administrador de RRHH/)).toBeInTheDocument();
  });
});
