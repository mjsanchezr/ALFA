/**
 * Pruebas de la pantalla «Consultar solicitudes»: totales por estado y por tipo, los mismos filtros
 * en la lista y en los totales, tiempos de respuesta, exportación a Excel y que el empleado no la
 * tiene.
 *
 * Qué prueba: shared/src/index.ts, frontend/src/App.tsx, frontend/src/modules/empresas/api.ts.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import type { Rol, Usuario } from '@alfa/shared';
import { App } from '../../../App';
import { cerrarSesion } from '../../empresas/api';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const TIPO = 'aaaaaaaa-0000-4000-8000-000000000001';
const EMPLEADO = 'eeeeeeee-0000-4000-8000-000000000001';

function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: 'u1',
    empresaId: EMPRESA,
    empleadoId: null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

/** fetch falso: responde según la ruta (sin /api) y guarda la consulta de cada llamada. */
function simularApi() {
  const llamadas: { ruta: string; consulta: URLSearchParams }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url, 'http://localhost');
      const ruta = u.pathname.replace(/^\/api/, '');
      llamadas.push({ ruta, consulta: u.searchParams });
      const cuerpo =
        ruta === '/solicitudes/totales'
          ? {
              porEstado: [{ estado: 'EN_REVISION', cantidad: 2, monto: '800.00' }],
              porTipo: [{ codigo: 'PRESTACIONES', cantidad: 2, monto: '800.00' }],
              tiempos: {
                respuestaHoras: 6.5,
                pagoHoras: 20,
                totalHoras: 60,
                decididas: 40,
                decididasEn48h: 38,
                pendientes: 3,
                pendientesMasDe48h: 1,
              },
            }
          : ruta === `/empresas/${EMPRESA}/tipos-anticipo`
            ? [{ id: TIPO, nombre: 'Anticipo de prestaciones sociales', codigo: 'PRESTACIONES' }]
            : ruta === '/empleados'
              ? {
                  datos: [{ id: EMPLEADO, nombre: 'Ana Pérez' }],
                  pagina: 1,
                  tamanoPagina: 100,
                  total: 1,
                }
              : { datos: [], pagina: 1, tamanoPagina: 20, total: 0 };
      return new Response(JSON.stringify(cuerpo), { status: 200 });
    }),
  );
  return llamadas;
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

describe('Gestión de solicitudes: consultar solicitudes (Brief v1.1)', () => {
  it('Finanzas abre con la consulta: totales por estado y por tipo', async () => {
    iniciarSesionComo('FINANZAS');
    simularApi();
    renderizar('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Consultar solicitudes' }),
    ).toBeInTheDocument();
    const menu = within(screen.getByRole('navigation', { name: 'Módulos' }));
    expect(menu.getByRole('link', { name: 'Consultar solicitudes' })).toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();

    const porEstado = within(await screen.findByRole('table', { name: 'Por estado' }));
    expect(porEstado.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Total: 2 solicitudes')).toBeInTheDocument();
    // Finanzas no filtra por empleado (la lista de empleados es de RRHH).
    expect(screen.queryByLabelText('Empleado')).not.toBeInTheDocument();
  });

  it('RRHH filtra por estado, tipo, empleado y fechas: los mismos filtros van a la lista y a los totales', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi();
    renderizar('/consultas');

    await screen.findByRole('option', { name: 'Ana Pérez' });
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'EN_REVISION');
    await userEvent.selectOptions(screen.getByLabelText('Tipo de anticipo'), TIPO);
    await userEvent.selectOptions(screen.getByLabelText('Empleado'), EMPLEADO);
    await userEvent.type(screen.getByLabelText('Desde'), '2026-10-01');
    await userEvent.click(screen.getByRole('button', { name: 'Consultar' }));

    await waitFor(() => {
      const ultimas = (ruta: string) => llamadas.filter((l) => l.ruta === ruta).at(-1)!.consulta;
      for (const consulta of [ultimas('/solicitudes'), ultimas('/solicitudes/totales')]) {
        expect(consulta.get('estado')).toBe('EN_REVISION');
        expect(consulta.get('tipoId')).toBe(TIPO);
        expect(consulta.get('empleadoId')).toBe(EMPLEADO);
        expect(consulta.get('desde')).toBe('2026-10-01');
        expect(consulta.get('hasta')).toBeNull();
      }
    });
  });

  it('muestra los tiempos de respuesta como indicadores', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    simularApi();
    renderizar('/consultas');
    const indicadores = within(await screen.findByRole('region', { name: 'Tiempos de respuesta' }));
    expect(indicadores.getByText('6,5 h')).toBeInTheDocument();
    expect(indicadores.getByText('2,5 días')).toBeInTheDocument();
    expect(indicadores.getByText('95 %')).toBeInTheDocument();
    expect(indicadores.getByText('38 de 40 decididas')).toBeInTheDocument();
    expect(indicadores.getByText('Pendientes con más de 48 h').closest('.cifra')).toHaveClass(
      'cifra-alerta',
    );
    expect(indicadores.getByText(/más de dos semanas/)).toBeInTheDocument();
  });

  it('exporta la consulta a Excel con los mismos filtros', async () => {
    iniciarSesionComo('FINANZAS');
    const llamadas = simularApi();
    const crearUrl = vi.fn(() => 'blob:consulta');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: vi.fn() }),
    );
    renderizar('/consultas');
    await screen.findByRole('region', { name: 'Tiempos de respuesta' });
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'PAGADA');
    await userEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Exportar a Excel (CSV)' }));
    await waitFor(() => expect(crearUrl).toHaveBeenCalled());
    const exportacion = llamadas.find((l) => l.ruta === '/solicitudes/exportar')!;
    expect(exportacion.consulta.get('estado')).toBe('PAGADA');
  });

  it('el empleado no tiene esta consulta', () => {
    iniciarSesionComo('EMPLEADO');
    simularApi();
    renderizar('/consultas');
    expect(
      screen.getByText('Esta consulta es para RRHH, Tesorería y Finanzas.'),
    ).toBeInTheDocument();
  });
});
