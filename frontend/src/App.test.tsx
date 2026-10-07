import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import { App } from './App';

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

  it('muestra la pantalla del módulo con su responsable', () => {
    // CU-03 sigue con la pantalla provisional hasta que su responsable la implemente.
    renderizar('/empleados');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Empleados');
    expect(screen.getByText('Miguel Goncalves')).toBeInTheDocument();
  });

  it('muestra 404 en rutas desconocidas', () => {
    renderizar('/no-existe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Página no encontrada');
  });
});
