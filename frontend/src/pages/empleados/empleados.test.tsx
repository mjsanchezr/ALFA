import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GestionEmpleados } from './GestionEmpleados';

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

const empleado = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  empresaId: 'e1',
  cedula: 'V-20111222',
  nombre: 'Ana Pérez',
  area: 'Operaciones',
  cargo: 'Analista',
  salarioIntegral: '400.00',
  fechaIngreso: '2023-01-16',
  activo: true,
  ...over,
});

const pagina = (datos: unknown[]) => ({
  datos,
  pagina: 1,
  tamanoPagina: 20,
  total: datos.length,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CU-03 gestión de empleados', () => {
  function montar(respuestas: (url: string, init?: RequestInit) => Response) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => respuestas(url, init));
    vi.stubGlobal('fetch', fetchMock);
    render(<GestionEmpleados />);
    return fetchMock;
  }

  it('lista los empleados activos al cargar y registra uno nuevo', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'POST'
        ? json(empleado('n1', { cedula: 'V-30999888', nombre: 'Luis Rojas' }), 201)
        : json(pagina([empleado('e-1')])),
    );

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    // La carga inicial pide solo los activos.
    expect(fetchMock.mock.calls[0][0]).toContain('activo=true');

    fireEvent.change(screen.getByLabelText('Cédula'), { target: { value: 'V-30999888' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Luis Rojas' } });
    fireEvent.change(screen.getByLabelText('Área'), { target: { value: 'Ventas' } });
    fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Vendedor' } });
    fireEvent.change(screen.getByLabelText('Salario integral'), { target: { value: '550.00' } });
    fireEvent.change(screen.getByLabelText('Fecha de ingreso'), {
      target: { value: '2024-03-01' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Registrar empleado' }));

    expect(await screen.findByText(/Luis Rojas registrado/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(post[0]).toBe('/api/empleados');
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      cedula: 'V-30999888',
      nombre: 'Luis Rojas',
      area: 'Ventas',
      cargo: 'Vendedor',
      salarioIntegral: '550.00',
      fechaIngreso: '2024-03-01',
    });
  });

  it('busca por cédula o nombre y filtra por área', async () => {
    const fetchMock = montar(() => json(pagina([empleado('e-1')])));
    await screen.findByText('Ana Pérez');

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Marta' } });
    fireEvent.change(screen.getByLabelText('Filtrar por área'), { target: { value: 'Ventas' } });
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    await waitFor(() => {
      const ultima = fetchMock.mock.calls.at(-1)![0] as string;
      expect(ultima).toContain('buscar=Marta');
      expect(ultima).toContain('area=Ventas');
    });
  });

  it('desactiva un empleado (RN-14) con DELETE sobre su id', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : json(pagina([empleado('emp-42', { nombre: 'Carla Díaz' })])),
    );

    const fila = (await screen.findByText('Carla Díaz')).closest('tr')!;
    await userEvent.click(within(fila).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true),
    );
    const del = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!;
    expect(del[0]).toBe('/api/empleados/emp-42');
  });

  it('carga en modo edición y guarda los cambios con PUT', async () => {
    const fetchMock = montar((_url, init) =>
      init?.method === 'PUT'
        ? json(empleado('emp-7', { area: 'Finanzas' }))
        : json(pagina([empleado('emp-7')])),
    );

    const fila = (await screen.findByText('Ana Pérez')).closest('tr')!;
    await userEvent.click(within(fila).getByRole('button', { name: 'Editar' }));

    // La cédula no se edita.
    expect(screen.getByLabelText('Cédula')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Área'), { target: { value: 'Finanzas' } });
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true),
    );
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(put[0]).toBe('/api/empleados/emp-7');
    expect(JSON.parse(put[1]!.body as string)).toMatchObject({ area: 'Finanzas' });
  });
});
