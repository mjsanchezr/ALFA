import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Notificacion, Rol, Usuario } from '@alfa/shared';
import { App } from '../../App';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const AVISO = '7c1a2e9b-7d41-4c1e-9a63-2f0b8f1d4c22';
const SOLICITUD = '5a1c2e9b-7d41-4c1e-9a63-2f0b8f1d4c11';

function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: 'cccccccc-0000-4000-8000-000000000001',
    empresaId: rol === 'ADMIN_PLATAFORMA' ? null : EMPRESA,
    empleadoId: null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

const aviso = (leida = false): Notificacion => ({
  id: AVISO,
  usuarioId: 'cccccccc-0000-4000-8000-000000000001',
  solicitudId: SOLICITUD,
  evento: 'solicitud_aprobada',
  canal: 'APP',
  titulo: 'Solicitud aprobada',
  mensaje: 'Una solicitud de anticipo fue aprobada.',
  estadoEnvio: 'ENVIADO',
  leida,
  fechaCreacion: '2026-10-01T14:00:00.000Z',
});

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
    <MemoryRouter initialEntries={['/notificaciones']}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('CU-04 bandeja de avisos', () => {
  it('sin sesión pide iniciar sesión', () => {
    simularApi({});
    renderizar();
    expect(screen.getByRole('link', { name: 'Inicia sesión' })).toBeInTheDocument();
  });

  it('muestra los avisos con el contador de no leídas y permite marcarlas', async () => {
    iniciarSesionComo('TESORERIA');
    let leida = false;
    simularApi({
      'GET /notificaciones': () => ({
        cuerpo: {
          datos: [aviso(leida)],
          pagina: 1,
          tamanoPagina: 20,
          total: 1,
          noLeidas: leida ? 0 : 1,
        },
      }),
      [`PATCH /notificaciones/${AVISO}/leida`]: () => {
        leida = true;
        return { cuerpo: aviso(true) };
      },
    });

    renderizar();
    expect(await screen.findByText('Solicitud aprobada')).toBeInTheDocument();
    expect(screen.getByText('1 sin leer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída' }));
    await waitFor(() => expect(screen.queryByText('1 sin leer')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Marcar como leída' })).not.toBeInTheDocument();
  });

  it('el administrador de la plataforma no tiene bandeja', () => {
    iniciarSesionComo('ADMIN_PLATAFORMA');
    simularApi({});
    renderizar();
    expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
  });
});
