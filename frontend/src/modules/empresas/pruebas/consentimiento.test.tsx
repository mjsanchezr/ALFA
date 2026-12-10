// Pruebas del consentimiento de datos (RF-EMR-05): el empleado que no lo aceptó pasa por esa pantalla al ingresar.
// Qué prueba: shared/src/index.ts, frontend/src/App.tsx, frontend/src/modules/empresas/api.ts.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import { VERSION_POLITICA_DATOS } from '@alfa/shared';
import { App } from '../../../App';
import { cerrarSesion } from '../api';

// Empleado de ejemplo: es el único rol al que se le exige aceptar la política.
const EMPLEADO = {
  id: 'u9',
  empresaId: 'e1',
  empleadoId: 'emp1',
  email: 'ana@industrias.demo',
  rol: 'EMPLEADO',
  activo: true,
};

/** Crea una respuesta HTTP falsa con cuerpo JSON (o vacía si el cuerpo es null). */
const json = (cuerpo: unknown, estado = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status: estado });

/** Monta la aplicación completa en la ruta indicada. */
const renderizar = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

// Tras cada prueba se restaura fetch y se borra la sesión.
afterEach(() => {
  vi.unstubAllGlobals();
  cerrarSesion();
});

/** Lo que responde GET /solicitudes cuando el empleado aún no tiene ninguna. */
const SIN_SOLICITUDES = { datos: [], pagina: 1, tamanoPagina: 20, total: 0 };

describe('CU-02 consentimiento de datos', () => {
  it('tras ingresar, el empleado sin consentimiento lo acepta antes de continuar', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/login') return json({ token: 't', expiraEn: 3600, usuario: EMPLEADO });
      if (url === '/api/auth/yo') return json({ ...EMPLEADO, consentimientoAceptado: false });
      if (url === '/api/auth/consentimiento') return new Response(null, { status: 201 });
      if (url.startsWith('/api/solicitudes')) return json(SIN_SOLICITUDES);
      return json({ estado: 'ok' });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderizar('/ingresar');

    await userEvent.type(screen.getByLabelText('Correo'), EMPLEADO.email);
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Alfa2026!');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    const boton = await screen.findByRole('button', { name: 'Aceptar y continuar' });
    expect(boton).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/Leí y acepto/));
    await userEvent.click(boton);

    // Al aceptar entra a su pantalla principal: sus solicitudes.
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mis solicitudes'),
    );
    const post = fetchMock.mock.calls.find(([url]) => url === '/api/auth/consentimiento')!;
    expect(JSON.parse((post as unknown as [string, RequestInit])[1].body as string)).toEqual({
      versionPolitica: VERSION_POLITICA_DATOS,
    });
  });

  it('si ya aceptó, entra directo al inicio', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/login')
          return json({ token: 't', expiraEn: 3600, usuario: EMPLEADO });
        if (url === '/api/auth/yo') return json({ ...EMPLEADO, consentimientoAceptado: true });
        if (url.startsWith('/api/solicitudes')) return json(SIN_SOLICITUDES);
        return json({ estado: 'ok' });
      }),
    );
    renderizar('/ingresar');
    await userEvent.type(screen.getByLabelText('Correo'), EMPLEADO.email);
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Alfa2026!');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mis solicitudes'),
    );
  });

  it('sin sesión pide iniciar sesión', () => {
    renderizar('/consentimiento');
    expect(screen.getByRole('link', { name: 'Inicia sesión' })).toBeInTheDocument();
  });
});
