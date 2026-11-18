// Pruebas del dashboard de reportes: acceso por rol, los ocho estados, totales, montos, errores y actualización automática.
// Se monta toda la App con un router en memoria y se simula la API reemplazando fetch.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import { ESTADOS_SOLICITUD, ETIQUETA_ESTADO, type Rol, type Usuario } from '@alfa/shared';
import { App } from '../../../App';
import type { Dashboard } from '../api';

// Ids fijos de prueba (empresa y usuario).
const EMPRESA = '11111111-1111-4111-8111-111111111111';
const USUARIO = 'cccccccc-0000-4000-8000-000000000001';

/** Deja una sesión guardada en sessionStorage como si el usuario ya hubiera ingresado con ese rol. */
function iniciarSesionComo(rol: Rol, id = USUARIO) {
  const usuario: Usuario = {
    id,
    empresaId: rol === 'ADMIN_PLATAFORMA' ? null : EMPRESA,
    empleadoId: null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

// Respuesta falsa: código HTTP (200 por defecto) y cuerpo JSON opcional.
type Respuesta = { estado?: number; cuerpo?: unknown };

/** fetch falso: responde según "MÉTODO /ruta" (sin la consulta) y guarda lo recibido. */
function simularApi(rutas: Record<string, (url: URL) => Respuesta | Promise<Respuesta>>) {
  const llamadas: { clave: string; url: URL; auth: string | null }[] = [];
  const fetchFalso = vi.fn(async (ruta: string, init: RequestInit = {}) => {
    const url = new URL(ruta, 'http://localhost');
    const clave = `${init.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
    llamadas.push({ clave, url, auth: new Headers(init.headers).get('Authorization') });
    const manejador = rutas[clave];
    const r = manejador
      ? await manejador(url)
      : { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: clave } };
    return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
      status: r.estado ?? 200,
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return llamadas;
}

/** Monta la aplicación completa en la ruta indicada. */
const renderizar = (ruta = '/reportes') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

/** Seis solicitudes en tres estados y tres tipos. Faltan cinco estados: el servidor no trae los vacíos. */
const dashboard: Dashboard = {
  porEstado: [
    { estado: 'EN_REVISION', cantidad: 2, monto: '1500.00' },
    { estado: 'PAGO_INSTRUIDO', cantidad: 1, monto: '750.00' },
    { estado: 'PAGADA', cantidad: 3, monto: '1234567.89' },
  ],
  porTipo: [
    { codigo: 'PRESTACIONES', cantidad: 4, monto: '1236817.09' },
    { codigo: 'JORNADA_EXTENDIDA', cantidad: 1, monto: '0.30' },
    { codigo: 'VIATICOS', cantidad: 1, monto: '0.50' },
  ],
};

// Dashboard sin solicitudes.
const vacio: Dashboard = { porEstado: [], porTipo: [] };

/** Texto de cada fila del cuerpo de una tabla: [encabezado de fila, ...celdas]. */
function filasDe(tabla: HTMLElement): string[][] {
  return within(tabla)
    .getAllByRole('row')
    .slice(1) // la primera es la de los encabezados de columna
    .map((fila) => Array.from(fila.querySelectorAll('th, td')).map((c) => c.textContent ?? ''));
}

// Cada prueba empieza sin sesión y termina restaurando fetch.
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('CU-04 dashboard de solicitudes (RF-REP-01)', () => {
  describe('quién lo ve', () => {
    it('sin sesión lleva al inicio de sesión y no llama a la API', () => {
      const llamadas = simularApi({});
      renderizar();
      expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(llamadas).toHaveLength(0);
    });

    it.each([['EMPLEADO'], ['TESORERIA'], ['ADMIN_PLATAFORMA']] as [Rol][])(
      '%s ve que la sección no aplica a su rol y no consulta nada',
      (rol) => {
        iniciarSesionComo(rol);
        const llamadas = simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
        renderizar();
        expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Inicia sesión' })).not.toBeInTheDocument();
        expect(llamadas).toHaveLength(0);
      },
    );

    it.each([['ADMIN_RRHH'], ['FINANZAS']] as [Rol][])('%s ve los datos', async (rol) => {
      iniciarSesionComo(rol);
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();
      expect(await screen.findByRole('table', { name: 'Por estado' })).toBeInTheDocument();
      expect(screen.getByRole('table', { name: 'Por tipo' })).toBeInTheDocument();
      expect(screen.queryByText(/no aplica a tu rol/)).not.toBeInTheDocument();
    });
  });

  describe('tabla por estado', () => {
    it('muestra los ocho estados en el orden de la máquina de estados, con ceros en los que el servidor no trae', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();

      const tabla = await screen.findByRole('table', { name: 'Por estado' });
      expect(filasDe(tabla)).toEqual([
        ['Borrador', '0', 'Bs. 0,00'],
        ['Enviada', '0', 'Bs. 0,00'],
        ['En revisión', '2', 'Bs. 1.500,00'],
        ['Aprobada', '0', 'Bs. 0,00'],
        ['Rechazada', '0', 'Bs. 0,00'],
        ['Cancelada', '0', 'Bs. 0,00'],
        ['Pago instruido', '1', 'Bs. 750,00'],
        ['Pagada', '3', 'Bs. 1.234.567,89'],
      ]);
      // Las etiquetas son las de ETIQUETA_ESTADO, no los códigos técnicos.
      expect(filasDe(tabla).map((f) => f[0])).toEqual(
        ESTADOS_SOLICITUD.map((e) => ETIQUETA_ESTADO[e]),
      );
      expect(screen.queryByText('EN_REVISION')).not.toBeInTheDocument();
      expect(screen.queryByText('PAGO_INSTRUIDO')).not.toBeInTheDocument();
    });

    it('el orden es el de ESTADOS_SOLICITUD aunque el servidor entregue las filas desordenadas', async () => {
      iniciarSesionComo('FINANZAS');
      simularApi({
        'GET /reportes/dashboard': () => ({
          cuerpo: { ...dashboard, porEstado: [...dashboard.porEstado].reverse() },
        }),
      });
      renderizar();
      const tabla = await screen.findByRole('table', { name: 'Por estado' });
      expect(filasDe(tabla).map((f) => f[0])).toEqual(
        ESTADOS_SOLICITUD.map((e) => ETIQUETA_ESTADO[e]),
      );
      expect(filasDe(tabla)[2]).toEqual(['En revisión', '2', 'Bs. 1.500,00']);
    });

    it('los montos se muestran tal como llegan, sin pasar por números de JavaScript', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      // El monto de 17 cifras es más de lo que guarda la base (NUMERIC(14,2)): un número de
      // JavaScript lo redondearía, y así se nota si algún monto deja de tratarse como texto.
      const enorme = '12345678901234567.89';
      simularApi({
        'GET /reportes/dashboard': () => ({
          cuerpo: {
            porEstado: [
              { estado: 'BORRADOR', cantidad: 1, monto: '0.10' },
              { estado: 'RECHAZADA', cantidad: 1, monto: enorme },
              { estado: 'PAGADA', cantidad: 2, monto: '999999999999.99' },
            ],
            porTipo: [{ codigo: 'PRESTACIONES', cantidad: 4, monto: enorme }],
          },
        }),
      });
      renderizar();
      const porEstado = filasDe(await screen.findByRole('table', { name: 'Por estado' }));
      expect(porEstado[0]).toEqual(['Borrador', '1', 'Bs. 0,10']);
      expect(porEstado[4]).toEqual(['Rechazada', '1', 'Bs. 12.345.678.901.234.567,89']);
      expect(porEstado[7]).toEqual(['Pagada', '2', 'Bs. 999.999.999.999,99']);
      const porTipo = filasDe(screen.getByRole('table', { name: 'Por tipo' }));
      expect(porTipo).toEqual([['Prestaciones sociales', '4', 'Bs. 12.345.678.901.234.567,89']]);
    });

    it('una empresa sin solicitudes ve los ocho estados en cero y el total en cero', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: vacio }) });
      renderizar();

      const tabla = await screen.findByRole('table', { name: 'Por estado' });
      const filas = filasDe(tabla);
      expect(filas).toHaveLength(8);
      for (const fila of filas) expect(fila.slice(1)).toEqual(['0', 'Bs. 0,00']);
      expect(screen.getByText('Total: 0 solicitudes')).toBeInTheDocument();
    });
  });

  describe('tabla por tipo y total', () => {
    it('muestra un nombre legible por tipo, no el código, y sus montos formateados', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();

      const tabla = await screen.findByRole('table', { name: 'Por tipo' });
      expect(filasDe(tabla)).toEqual([
        ['Prestaciones sociales', '4', 'Bs. 1.236.817,09'],
        ['Reembolso por jornada extendida', '1', 'Bs. 0,30'],
        ['Viáticos', '1', 'Bs. 0,50'],
      ]);
      expect(screen.queryByText('PRESTACIONES')).not.toBeInTheDocument();
      expect(screen.queryByText('JORNADA_EXTENDIDA')).not.toBeInTheDocument();
      expect(screen.queryByText('VIATICOS')).not.toBeInTheDocument();
    });

    it('sin solicitudes por tipo no dibuja la tabla: explica que todavía no hay nada', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: vacio }) });
      renderizar();
      expect(await screen.findByRole('table', { name: 'Por estado' })).toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Por tipo' })).not.toBeInTheDocument();
      expect(screen.getByText(/Todavía no hay solicitudes para mostrar por tipo/)).toBeVisible();
    });

    it('un código de tipo que la pantalla no conoce se muestra tal cual en vez de romperse', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({
        'GET /reportes/dashboard': () => ({
          cuerpo: { porEstado: [], porTipo: [{ codigo: 'OTRO_TIPO', cantidad: 1, monto: '5.00' }] },
        }),
      });
      renderizar();
      const tabla = await screen.findByRole('table', { name: 'Por tipo' });
      expect(filasDe(tabla)).toEqual([['OTRO_TIPO', '1', 'Bs. 5,00']]);
    });

    it('muestra el total de solicitudes, en singular y en plural', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      let cuerpo: Dashboard = dashboard;
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo }) });
      const { unmount } = renderizar();
      expect(await screen.findByText('Total: 6 solicitudes')).toBeInTheDocument();
      unmount();

      cuerpo = {
        porEstado: [{ estado: 'EN_REVISION', cantidad: 1, monto: '10.00' }],
        porTipo: [{ codigo: 'PRESTACIONES', cantidad: 1, monto: '10.00' }],
      };
      renderizar();
      expect(await screen.findByText('Total: 1 solicitud')).toBeInTheDocument();
    });

    it('resume arriba lo que está por revisar, por pagar y lo ya pagado', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();
      const cifra = (etiqueta: string) =>
        screen.getByText(etiqueta, { selector: 'dt' }).nextElementSibling?.textContent;

      expect(await screen.findByText('Por revisar', { selector: 'dt' })).toBeVisible();
      expect(cifra('Por revisar')).toBe('2');
      expect(cifra('Por pagar')).toBe('1');
      expect(cifra('Pagadas')).toBe('3');
      expect(cifra('Monto pagado')).toBe('Bs. 1.234.567,89');
    });

    it('el resumen queda en cero cuando no hay solicitudes', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: vacio }) });
      renderizar();
      const cifra = (etiqueta: string) =>
        screen.getByText(etiqueta, { selector: 'dt' }).nextElementSibling?.textContent;

      expect(await screen.findByText('Pagadas', { selector: 'dt' })).toBeVisible();
      expect(cifra('Por revisar')).toBe('0');
      expect(cifra('Monto pagado')).toBe('Bs. 0,00');
    });
  });

  describe('carga, error y accesibilidad', () => {
    it('usa el cliente de la API: manda el token y no envía ningún empresaId', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      const llamadas = simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();
      await screen.findByRole('table', { name: 'Por estado' });

      expect(llamadas).toHaveLength(1);
      expect(llamadas[0].clave).toBe('GET /reportes/dashboard');
      expect(llamadas[0].auth).toBe('Bearer token-de-prueba');
      expect(llamadas[0].url.search).toBe('');
    });

    it('muestra "Cargando" mientras llega la respuesta y luego los datos', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      let entregar: (r: Respuesta) => void = () => undefined;
      simularApi({
        'GET /reportes/dashboard': () =>
          new Promise<Respuesta>((resolver) => (entregar = resolver)),
      });
      renderizar();

      expect(screen.getByRole('status')).toHaveTextContent('Cargando el dashboard…');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Total:/)).not.toBeInTheDocument();

      await act(async () => entregar({ cuerpo: dashboard }));
      expect(await screen.findByRole('table', { name: 'Por estado' })).toBeInTheDocument();
      expect(screen.queryByText(/Cargando/)).not.toBeInTheDocument();
    });

    it('muestra el error de la API sin inventar datos', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({
        'GET /reportes/dashboard': () => ({
          estado: 500,
          cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' },
        }),
      });
      renderizar();

      expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Total:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Cargando/)).not.toBeInTheDocument();
    });

    it('si no hay conexión muestra un mensaje en español', async () => {
      iniciarSesionComo('FINANZAS');
      simularApi({
        'GET /reportes/dashboard': () => {
          throw new TypeError('Failed to fetch');
        },
      });
      renderizar();
      expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el dashboard');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('si la sesión cambia, no deja a la vista los datos del usuario anterior', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      let consultas = 0;
      let entregar: (r: Respuesta) => void = () => undefined;
      simularApi({
        'GET /reportes/dashboard': () => {
          consultas += 1;
          return consultas === 1
            ? { cuerpo: dashboard }
            : new Promise<Respuesta>((resolver) => (entregar = resolver));
        },
      });
      renderizar();
      expect(await screen.findByText('Total: 6 solicitudes')).toBeInTheDocument();

      // Otra persona, de otra empresa, inicia sesión en la misma ventana.
      act(() => {
        iniciarSesionComo('FINANZAS', 'dddddddd-0000-4000-8000-000000000002');
        window.dispatchEvent(new Event('alfa:sesion'));
      });

      expect(await screen.findByText('Cargando el dashboard…')).toBeInTheDocument();
      expect(screen.queryByText('Total: 6 solicitudes')).not.toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();

      await act(async () =>
        entregar({
          cuerpo: { porEstado: [{ estado: 'PAGADA', cantidad: 9, monto: '90.00' }], porTipo: [] },
        }),
      );
      expect(await screen.findByText('Total: 9 solicitudes')).toBeInTheDocument();
    });

    it('las tablas son accesibles: tienen nombre, encabezados de columna y de fila', async () => {
      iniciarSesionComo('ADMIN_RRHH');
      simularApi({ 'GET /reportes/dashboard': () => ({ cuerpo: dashboard }) });
      renderizar();

      for (const [nombre, primeraColumna, filas] of [
        ['Por estado', 'Estado', 8],
        ['Por tipo', 'Tipo de anticipo', 3],
      ] as const) {
        const tabla = await screen.findByRole('table', { name: nombre });
        const columnas = within(tabla).getAllByRole('columnheader');
        expect(columnas.map((c) => c.textContent)).toEqual([primeraColumna, 'Cantidad', 'Monto']);
        expect(within(tabla).getAllByRole('rowheader')).toHaveLength(filas);
      }
      // Dos secciones con título: Por estado y Por tipo.
      expect(screen.getByRole('heading', { level: 2, name: 'Por estado' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Por tipo' })).toBeInTheDocument();
    });
  });

  it('desde la bandeja de avisos, RRHH llega al dashboard con el enlace', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    simularApi({
      'GET /notificaciones': () => ({
        cuerpo: { datos: [], pagina: 1, tamanoPagina: 10, total: 0, noLeidas: 0 },
      }),
      'GET /reportes/dashboard': () => ({ cuerpo: dashboard }),
    });
    renderizar('/notificaciones');

    fireEvent.click(await screen.findByRole('link', { name: 'Ver dashboard de solicitudes' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Dashboard de solicitudes' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Total: 6 solicitudes')).toBeInTheDocument();
  });
});
