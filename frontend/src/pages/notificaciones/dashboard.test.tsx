import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Rol, Usuario } from '@alfa/shared';
import { App } from '../../App';

const EMPRESA = '11111111-1111-4111-8111-111111111111';

function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: 'cccccccc-0000-4000-8000-000000000001',
    empresaId: rol === 'ADMIN_PLATAFORMA' ? null : EMPRESA,
    empleadoId: rol === 'EMPLEADO' ? 'eeeeeeee-0000-4000-8000-000000000001' : null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

type Respuesta = { estado?: number; cuerpo?: unknown };
function simularApi(rutas: Record<string, () => Respuesta>) {
  const fetchFalso = vi.fn(async (url: string, init: RequestInit = {}) => {
    const clave = `${init.method ?? 'GET'} ${url.replace(/^\/api/, '').split('?')[0]}`;
    const r = rutas[clave]
      ? rutas[clave]()
      : { estado: 404, cuerpo: { codigo: 'NO', mensaje: clave } };
    return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
      status: r.estado ?? 200,
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
}

const renderizar = () =>
  render(
    <MemoryRouter initialEntries={['/reportes']}>
      <App />
    </MemoryRouter>,
  );

const dashboard = {
  porEstado: [
    { estado: 'EN_REVISION', cantidad: 2, monto: '1500.00' },
    { estado: 'PAGADA', cantidad: 1, monto: '750.00' },
  ],
  porTipo: [{ codigo: 'PRESTACIONES', cantidad: 3, monto: '2250.00' }],
};

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('CU-04 dashboard de solicitudes', () => {
  it('sin sesión pide iniciar sesión', () => {
    simularApi({});
    renderizar();
    expect(screen.getByRole('link', { name: 'Inicia sesión' })).toBeInTheDocument();
  });

  it('RRHH ve los conteos y montos por estado y por tipo', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
    renderizar();

    // Estados con su etiqueta legible y montos en formato venezolano.
    expect(await screen.findByText('En revisión')).toBeInTheDocument();
    expect(screen.getByText('Bs. 1.500,00')).toBeInTheDocument();
    expect(screen.getByText('Pagada')).toBeInTheDocument();
    expect(screen.getByText('PRESTACIONES')).toBeInTheDocument();
    expect(screen.getByText('Bs. 2.250,00')).toBeInTheDocument();
    expect(screen.getByText('3 solicitudes')).toBeInTheDocument();
  });

  it('el empleado no ve el dashboard', () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
    renderizar();
    expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
  });
});
