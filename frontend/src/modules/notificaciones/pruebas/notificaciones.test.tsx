// Pruebas de la bandeja de avisos: listado, filtro de no leídos, paginación, marcar como leído, errores y acceso por rol.
// Se monta toda la App con un router en memoria y se simula la API reemplazando fetch.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Notificacion, Rol, Usuario } from '@alfa/shared';
import { App } from '../../../App';

// Ids fijos de prueba (empresa, usuario y solicitud).
const EMPRESA = '11111111-1111-4111-8111-111111111111';
const USUARIO = 'cccccccc-0000-4000-8000-000000000001';
const SOLICITUD = '5a1c2e9b-7d41-4c1e-9a63-2f0b8f1d4c11';

/** Deja una sesión guardada en sessionStorage como si el usuario ya hubiera ingresado con ese rol. */
function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: USUARIO,
    empresaId: rol === 'ADMIN_PLATAFORMA' ? null : EMPRESA,
    empleadoId: null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

/** Aviso de ejemplo numerado (n) para distinguirlos; "cambios" sobrescribe campos. */
const aviso = (n: number, cambios: Partial<Notificacion> = {}): Notificacion => ({
  id: `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`,
  usuarioId: USUARIO,
  solicitudId: SOLICITUD,
  evento: 'solicitud_aprobada',
  canal: 'APP',
  titulo: `Tu solicitud fue aprobada ${n}`,
  mensaje: `Tu solicitud por 750,00 VES fue aprobada (${n}).`,
  estadoEnvio: 'ENVIADO',
  leida: false,
  fechaCreacion: '2026-10-02T14:30:00.000Z',
  ...cambios,
});

// Respuesta falsa: código HTTP (200 por defecto) y cuerpo JSON opcional.
type Respuesta = { estado?: number; cuerpo?: unknown };

/** fetch falso: responde según "MÉTODO /ruta" (sin la consulta) y guarda lo recibido. */
function simularApi(rutas: Record<string, (url: URL) => Respuesta>) {
  const llamadas: { clave: string; url: URL; auth: string | null }[] = [];
  const fetchFalso = vi.fn(async (ruta: string, init: RequestInit = {}) => {
    const url = new URL(ruta, 'http://localhost');
    const clave = `${init.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
    const auth = new Headers(init.headers).get('Authorization');
    llamadas.push({ clave, url, auth });
    const manejador = rutas[clave];
    const r = manejador
      ? manejador(url)
      : { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: clave } };
    return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
      status: r.estado ?? 200,
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return llamadas;
}

/** Envuelve avisos en el formato de página de la API, con el contador de no leídos. */
const pagina = (datos: Notificacion[], extra: object = {}) => ({
  datos,
  pagina: 1,
  tamanoPagina: 10,
  total: datos.length,
  noLeidas: datos.filter((n) => !n.leida).length,
  ...extra,
});

/** Monta la aplicación completa en la ruta indicada. */
const renderizar = (ruta = '/notificaciones') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

// Cada prueba empieza sin sesión y termina restaurando fetch.
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('CU-04 bandeja de avisos', () => {
  it('sin sesión lleva al inicio de sesión y no llama a la API', () => {
    const llamadas = simularApi({});
    renderizar();
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(llamadas).toHaveLength(0);
  });

  it('el administrador de la plataforma ve que no aplica a su rol y no consulta avisos', () => {
    iniciarSesionComo('ADMIN_PLATAFORMA');
    const llamadas = simularApi({});
    renderizar();
    expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
    expect(llamadas).toHaveLength(0);
  });

  it('muestra los avisos con título, mensaje, fecha, contador y enlace a la solicitud', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      'GET /notificaciones': () => ({
        cuerpo: pagina([aviso(1), aviso(2, { leida: true, solicitudId: null })]),
      }),
    });
    renderizar();

    expect(await screen.findByText('Tu solicitud fue aprobada 1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Mis avisos' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 sin leer');
    expect(screen.getByText('Tu solicitud por 750,00 VES fue aprobada (1).')).toBeInTheDocument();

    // La fecha se muestra en es-VE y la hora de Venezuela (UTC-4): 14:30 UTC → 10:30.
    const fechas = screen.getAllByText(/2026/);
    expect(fechas).toHaveLength(2);
    expect(fechas[0]).toHaveTextContent(/oct/i);
    expect(fechas[0]).toHaveTextContent(/10:30/);
    expect(fechas[0].tagName).toBe('TIME');
    expect(fechas[0]).toHaveAttribute('datetime', '2026-10-02T14:30:00.000Z');

    // Solo el aviso con solicitud tiene enlace; solo el no leído tiene botón.
    const enlaces = screen.getAllByRole('link', { name: 'Ver solicitud' });
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0]).toHaveAttribute('href', `/solicitudes/${SOLICITUD}`);
    expect(screen.getAllByRole('button', { name: 'Marcar como leída' })).toHaveLength(1);
    expect(screen.getAllByText('Sin leer', { selector: '.estado' })).toHaveLength(1);

    // Usa el cliente de la API: manda el token.
    expect(llamadas[0].auth).toBe('Bearer token-de-prueba');
    expect(llamadas[0].url.searchParams.get('leida')).toBeNull();
  });

  it('marcar como leída baja el contador y actualiza el aviso', async () => {
    iniciarSesionComo('EMPLEADO');
    const nuevo = aviso(1);
    let leido = false;
    const llamadas = simularApi({
      'GET /notificaciones': () => ({
        cuerpo: pagina([leido ? { ...nuevo, leida: true } : nuevo, aviso(2)]),
      }),
      [`PATCH /notificaciones/${nuevo.id}/leida`]: () => {
        leido = true;
        return { cuerpo: { ...nuevo, leida: true } };
      },
    });
    renderizar();
    await screen.findByText('Tu solicitud fue aprobada 1');
    expect(screen.getByRole('status')).toHaveTextContent('2 sin leer');

    fireEvent.click(screen.getAllByRole('button', { name: 'Marcar como leída' })[0]);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 sin leer'));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Marcar como leída' })).toHaveLength(1),
    );
    expect(llamadas.some((l) => l.clave === `PATCH /notificaciones/${nuevo.id}/leida`)).toBe(true);
    // Tras marcar, se vuelve a consultar para confirmar el contador con la API.
    await waitFor(() =>
      expect(llamadas.filter((l) => l.clave === 'GET /notificaciones')).toHaveLength(2),
    );
  });

  it('si no se puede marcar, muestra el error y deja el contador igual', async () => {
    iniciarSesionComo('EMPLEADO');
    const nuevo = aviso(1);
    simularApi({
      'GET /notificaciones': () => ({ cuerpo: pagina([nuevo]) }),
      [`PATCH /notificaciones/${nuevo.id}/leida`]: () => ({
        estado: 403,
        cuerpo: { codigo: 'ACCESO_DENEGADO', mensaje: 'Acceso denegado' },
      }),
    });
    renderizar();
    await screen.findByText('Tu solicitud fue aprobada 1');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Acceso denegado');
    expect(screen.getByRole('status')).toHaveTextContent('1 sin leer');
    expect(screen.getByRole('button', { name: 'Marcar como leída' })).toBeEnabled();
  });

  it('el filtro "Sin leer" pide solo los no leídos y "Todos" los pide todos', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      'GET /notificaciones': (url) => ({
        cuerpo:
          url.searchParams.get('leida') === 'false'
            ? pagina([aviso(1)], { noLeidas: 1 })
            : pagina([aviso(1), aviso(2, { leida: true })], { noLeidas: 1 }),
      }),
    });
    renderizar();
    await screen.findByText('Tu solicitud fue aprobada 2');
    expect(screen.getByRole('button', { name: 'Todos', pressed: true })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sin leer' }));
    await waitFor(() =>
      expect(screen.queryByText('Tu solicitud fue aprobada 2')).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Sin leer', pressed: true })).toBeInTheDocument();
    expect(llamadas.at(-1)?.url.searchParams.get('leida')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(await screen.findByText('Tu solicitud fue aprobada 2')).toBeInTheDocument();
    expect(llamadas.at(-1)?.url.searchParams.get('leida')).toBeNull();
  });

  it('pagina: pide la página siguiente y vuelve a la anterior', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      'GET /notificaciones': (url) => {
        const p = Number(url.searchParams.get('pagina'));
        return {
          cuerpo: pagina([aviso(p)], { pagina: p, tamanoPagina: 10, total: 25, noLeidas: 25 }),
        };
      },
    });
    renderizar();
    await screen.findByText('Tu solicitud fue aprobada 1');
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Tu solicitud fue aprobada 2')).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
    expect(llamadas.at(-1)?.url.searchParams.get('pagina')).toBe('2');
    expect(llamadas.at(-1)?.url.searchParams.get('tamanoPagina')).toBe('10');

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await screen.findByText('Tu solicitud fue aprobada 1')).toBeInTheDocument();
  });

  it('sin avisos muestra el estado vacío (y otro texto en "Sin leer")', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    simularApi({ 'GET /notificaciones': () => ({ cuerpo: pagina([]) }) });
    renderizar();
    expect(await screen.findByText('Todavía no tienes avisos.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 sin leer');
    expect(screen.queryByRole('list', { name: 'Avisos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sin leer' }));
    expect(await screen.findByText('No tienes avisos sin leer.')).toBeInTheDocument();
  });

  it('muestra el error de la API sin inventar avisos', async () => {
    iniciarSesionComo('FINANZAS');
    simularApi({
      'GET /notificaciones': () => ({
        estado: 500,
        cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' },
      }),
    });
    renderizar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
    expect(screen.queryByRole('list', { name: 'Avisos' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Cargando/)).not.toBeInTheDocument();
  });

  it('muestra "Cargando" mientras llega la respuesta', async () => {
    iniciarSesionComo('TESORERIA');
    simularApi({ 'GET /notificaciones': () => ({ cuerpo: pagina([aviso(1)]) }) });
    renderizar();
    expect(screen.getByText('Cargando avisos…')).toBeInTheDocument();
    await screen.findByText('Tu solicitud fue aprobada 1');
    expect(screen.queryByText('Cargando avisos…')).not.toBeInTheDocument();
  });

  it('al marcar el último aviso sin leer de una página vuelve a la anterior', async () => {
    iniciarSesionComo('EMPLEADO');
    const ultimo = aviso(11);
    let marcado = false;
    const llamadas = simularApi({
      'GET /notificaciones': (url) => {
        const p = Number(url.searchParams.get('pagina'));
        const total = marcado ? 10 : 11;
        const datos = p === 1 ? [aviso(1)] : marcado ? [] : [ultimo];
        return { cuerpo: pagina(datos, { pagina: p, total, noLeidas: total }) };
      },
      [`PATCH /notificaciones/${ultimo.id}/leida`]: () => {
        marcado = true;
        return { cuerpo: { ...ultimo, leida: true } };
      },
    });
    renderizar();
    await screen.findByText('Tu solicitud fue aprobada 1');
    fireEvent.click(screen.getByRole('button', { name: 'Sin leer' }));
    await screen.findByText('Página 1 de 2');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Tu solicitud fue aprobada 11');

    fireEvent.click(screen.getByRole('button', { name: 'Marcar como leída' }));

    expect(await screen.findByText('Tu solicitud fue aprobada 1')).toBeInTheDocument();
    expect(screen.queryByText('Tu solicitud fue aprobada 11')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('10 sin leer');
    expect(llamadas.at(-1)?.url.searchParams.get('pagina')).toBe('1');
  });

  it('la lista es accesible: una lista con nombre y avisos como elementos', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({ 'GET /notificaciones': () => ({ cuerpo: pagina([aviso(1), aviso(2)]) }) });
    renderizar();
    const lista = await screen.findByRole('list', { name: 'Avisos' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    expect(within(lista).getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });

  describe('enlace al dashboard de solicitudes', () => {
    const enlace = () => screen.queryByRole('link', { name: 'Ver dashboard de solicitudes' });

    it.each([['ADMIN_RRHH'], ['FINANZAS']] as [Rol][])(
      '%s ve el enlace y apunta a /reportes',
      async (rol) => {
        iniciarSesionComo(rol);
        simularApi({ 'GET /notificaciones': () => ({ cuerpo: pagina([aviso(1)]) }) });
        renderizar();
        await screen.findByText('Tu solicitud fue aprobada 1');
        expect(enlace()).toHaveAttribute('href', '/reportes');
      },
    );

    it.each([['EMPLEADO'], ['TESORERIA']] as [Rol][])(
      '%s no ve el enlace: el dashboard no es para su rol',
      async (rol) => {
        iniciarSesionComo(rol);
        simularApi({ 'GET /notificaciones': () => ({ cuerpo: pagina([aviso(1)]) }) });
        renderizar();
        await screen.findByText('Tu solicitud fue aprobada 1');
        expect(enlace()).not.toBeInTheDocument();
      },
    );

    it('sin sesión y para el administrador de la plataforma tampoco aparece', () => {
      simularApi({});
      const { unmount } = renderizar();
      expect(enlace()).not.toBeInTheDocument();
      unmount();

      iniciarSesionComo('ADMIN_PLATAFORMA');
      renderizar();
      expect(enlace()).not.toBeInTheDocument();
    });
  });
});
