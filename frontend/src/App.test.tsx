import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import { App } from './App';
import { MODULOS } from './modulos';
import { ModuloPendiente } from './pages/ModuloPendiente';

function renderizar(ruta = '/') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('muestra la propuesta de valor y los cuatro módulos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ estado: 'ok' }))),
    );
    renderizar();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/sin esperar semanas/);
    for (const codigo of ['CU-01', 'CU-02', 'CU-03', 'CU-04']) {
      expect(screen.getByText(codigo)).toBeInTheDocument();
    }
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('API conectada'));
  });

  it('indica cuando la API no está disponible', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')));
    renderizar();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('API no disponible'));
  });

  it('la pantalla provisional de un módulo muestra su responsable', () => {
    // Cada módulo reemplaza su pantalla provisional al implementarse: se prueba el componente
    // y no una ruta, que deja de ser provisional cuando su responsable entrega.
    const modulo = MODULOS.find((m) => m.codigo === 'CU-04')!;
    render(<ModuloPendiente modulo={modulo} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(modulo.titulo);
    expect(screen.getByText(modulo.responsable)).toBeInTheDocument();
  });

  it('la ruta de Empleados abre la pantalla de CU-03 (sin sesión, invita a ingresar)', () => {
    renderizar('/empleados');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Empleados');
    expect(screen.getByRole('link', { name: 'Inicia sesión' })).toBeInTheDocument();
  });

  it('muestra 404 en rutas desconocidas', () => {
    renderizar('/no-existe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Página no encontrada');
  });
});
