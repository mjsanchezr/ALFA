// Pruebas de los comunicados de RRHH: crear (con confirmación), corregir, eliminar, ver cuántos los leyeron y lo que ve el personal.
// Qué prueba: shared/src/index.ts, frontend/src/App.tsx, frontend/src/modules/empresas/api.ts.
// Se monta toda la App con un router en memoria y se simula la API reemplazando fetch.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import type { ComunicadoEnviado, ComunicadoRecibido, Rol, Usuario } from '@alfa/shared';
import { App } from '../../../App';
import { cerrarSesion } from '../../empresas/api';

// Ids fijos de prueba (empresa y comunicado).
const EMPRESA = '11111111-1111-4111-8111-111111111111';
const ID = 'cccccccc-0000-4000-8000-000000000001';

/** Deja una sesión guardada en sessionStorage como si el usuario ya hubiera ingresado con ese rol. */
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

/** Comunicado tal como lo ve RRHH (con destinatarios y lecturas); "cambios" sobrescribe campos. */
const enviada = (cambios: Partial<ComunicadoEnviado> = {}): ComunicadoEnviado => ({
  id: ID,
  titulo: 'Pago de utilidades',
  mensaje: 'El 15 de diciembre se pagan las utilidades.',
  fechaCreacion: '2026-10-16T14:30:00.000Z',
  fechaEdicion: null,
  autorId: 'u1',
  destinatarios: 2,
  lecturas: 1,
  ...cambios,
});

/** Comunicado tal como lo ve el personal (con la marca de leído); "cambios" sobrescribe campos. */
const recibida = (cambios: Partial<ComunicadoRecibido> = {}): ComunicadoRecibido => ({
  id: ID,
  titulo: 'Pago de utilidades',
  mensaje: 'El 15 de diciembre se pagan las utilidades.',
  fechaCreacion: '2026-10-16T14:30:00.000Z',
  fechaEdicion: null,
  leido: false,
  ...cambios,
});

// Respuesta falsa: código HTTP (200 por defecto) y cuerpo JSON opcional.
type Respuesta = { estado?: number; cuerpo?: unknown };

/** fetch falso: responde según "MÉTODO /ruta" (sin /api ni la consulta) y guarda cada llamada. */
function simularApi(rutas: Record<string, Respuesta | ((cuerpo: unknown) => Respuesta)>) {
  const llamadas: { clave: string; cuerpo: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (ruta: string, init: RequestInit = {}) => {
      const url = new URL(ruta, 'http://localhost');
      const clave = `${init.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
      const cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      llamadas.push({ clave, cuerpo });
      const manejador = rutas[clave];
      const r =
        typeof manejador === 'function'
          ? manejador(cuerpo)
          : (manejador ?? { estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: clave } });
      return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
        status: r.estado ?? 200,
      });
    }),
  );
  return llamadas;
}

/** Envuelve datos en el formato de página que devuelve la API. */
const pagina = (datos: unknown[], extra: object = {}) => ({
  datos,
  pagina: 1,
  tamanoPagina: 20,
  total: datos.length,
  ...extra,
});

/** Monta la aplicación completa en la ruta indicada. */
const renderizar = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

/** Escribe el título y el mensaje de una notificación nueva y presiona «Enviar a todo el personal». */
async function escribirYEnviar() {
  await userEvent.type(screen.getByLabelText('Título'), 'Pago de utilidades');
  await userEvent.type(screen.getByLabelText('Mensaje'), 'Se pagan el 15 de diciembre.');
  await userEvent.click(screen.getByRole('button', { name: 'Enviar a todo el personal' }));
}

/** El resumen que se muestra antes de enviar una notificación nueva. */
const resumenDeEnvio = async () =>
  within(
    await screen.findByRole('alertdialog', {
      name: '¿Enviar esta notificación a todo el personal?',
    }),
  );

// Tras cada prueba se restaura fetch y se borra la sesión.
afterEach(() => {
  vi.unstubAllGlobals();
  cerrarSesion();
});

describe('Gestión de notificaciones: RRHH al personal (Brief v1.1)', () => {
  it('RRHH ve «Notificaciones» en su menú y, tras confirmar, envía una notificación a todo el personal', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({
      'GET /comunicados': { cuerpo: pagina([]) },
      'POST /comunicados': (cuerpo) => ({
        estado: 201,
        cuerpo: enviada({ ...(cuerpo as object), lecturas: 0 }),
      }),
    });
    renderizar('/comunicados');

    const menu = within(screen.getByRole('navigation', { name: 'Módulos' }));
    expect(menu.getByRole('link', { name: 'Notificaciones' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await screen.findByText('Todavía no has enviado notificaciones.')).toBeInTheDocument();

    await escribirYEnviar();
    await userEvent.click((await resumenDeEnvio()).getByRole('button', { name: 'Sí, enviar' }));

    expect(await screen.findByText('Notificación enviada a 2 personas.')).toBeInTheDocument();
    const envios = llamadas.filter((l) => l.clave === 'POST /comunicados');
    expect(envios).toHaveLength(1);
    expect(envios[0].cuerpo).toEqual({
      titulo: 'Pago de utilidades',
      mensaje: 'Se pagan el 15 de diciembre.',
    });
    // Salió bien: el resumen se cierra y el formulario queda vacío para otra notificación.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('');
    expect(screen.getByLabelText('Mensaje')).toHaveValue('');
  });

  it('antes de enviar muestra el título y el mensaje sin llamar a la API', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({ 'GET /comunicados': { cuerpo: pagina([]) } });
    renderizar('/comunicados');
    await screen.findByText('Todavía no has enviado notificaciones.');

    await escribirYEnviar();

    const resumen = await resumenDeEnvio();
    expect(resumen.getByText('Título').nextElementSibling).toHaveTextContent('Pago de utilidades');
    expect(resumen.getByText('Mensaje').nextElementSibling).toHaveTextContent(
      'Se pagan el 15 de diciembre.',
    );
    expect(resumen.getByRole('button', { name: 'Sí, enviar' })).toHaveFocus();
    expect(resumen.getByRole('button', { name: 'Corregir' })).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === 'POST /comunicados')).toBe(false);
  });

  it('«Corregir» vuelve al formulario con el título y el mensaje escritos, sin enviar', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({ 'GET /comunicados': { cuerpo: pagina([]) } });
    renderizar('/comunicados');
    await screen.findByText('Todavía no has enviado notificaciones.');

    await escribirYEnviar();
    await userEvent.click((await resumenDeEnvio()).getByRole('button', { name: 'Corregir' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Pago de utilidades');
    expect(screen.getByLabelText('Título')).toHaveFocus();
    expect(screen.getByLabelText('Mensaje')).toHaveValue('Se pagan el 15 de diciembre.');
    expect(llamadas.some((l) => l.clave === 'POST /comunicados')).toBe(false);
  });

  it('si el envío falla, muestra el error y conserva el título y el mensaje', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({
      'GET /comunicados': { cuerpo: pagina([]) },
      'POST /comunicados': {
        estado: 500,
        cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' },
      },
    });
    renderizar('/comunicados');
    await screen.findByText('Todavía no has enviado notificaciones.');

    await escribirYEnviar();
    await userEvent.click((await resumenDeEnvio()).getByRole('button', { name: 'Sí, enviar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
    expect(llamadas.filter((l) => l.clave === 'POST /comunicados')).toHaveLength(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Pago de utilidades');
    expect(screen.getByLabelText('Mensaje')).toHaveValue('Se pagan el 15 de diciembre.');
    expect(screen.queryByText(/Notificación enviada/)).not.toBeInTheDocument();
  });

  it('RRHH ve cuántos la leyeron, la corrige y la elimina con confirmación', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({
      'GET /comunicados': { cuerpo: pagina([enviada()]) },
      [`PUT /comunicados/${ID}`]: (cuerpo) => ({
        cuerpo: enviada({ ...(cuerpo as object), fechaEdicion: '2026-10-17T10:00:00.000Z' }),
      }),
      [`DELETE /comunicados/${ID}`]: { estado: 204 },
    });
    renderizar('/comunicados');

    expect(await screen.findByText('Leída por 1 de 2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Modificar Pago de utilidades' }));
    const lista = within(screen.getByRole('list', { name: 'Notificaciones enviadas' }));
    const mensaje = lista.getByLabelText('Mensaje');
    await userEvent.clear(mensaje);
    await userEvent.type(mensaje, 'Se pagan el 16 de diciembre.');
    await userEvent.click(lista.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await screen.findByText('Notificación corregida. El personal ve la versión nueva.'),
    ).toBeInTheDocument();
    expect(llamadas.find((l) => l.clave === `PUT /comunicados/${ID}`)!.cuerpo).toEqual({
      titulo: 'Pago de utilidades',
      mensaje: 'Se pagan el 16 de diciembre.',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Eliminar Pago de utilidades' }));
    const confirmacion = within(await screen.findByRole('alertdialog'));
    expect(llamadas.some((l) => l.clave.startsWith('DELETE'))).toBe(false);
    await userEvent.click(confirmacion.getByRole('button', { name: 'Sí, eliminar' }));
    expect(
      await screen.findByText('Notificación eliminada: Pago de utilidades.'),
    ).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === `DELETE /comunicados/${ID}`)).toBe(true);
  });

  it('el empleado ve las notificaciones de RRHH en «Avisos», separadas, y las marca como leídas', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      'GET /notificaciones': { cuerpo: pagina([], { noLeidas: 0, tamanoPagina: 10 }) },
      'GET /comunicados/recibidos': {
        cuerpo: pagina([recibida({ fechaEdicion: '2026-10-17T10:00:00.000Z' })], { noLeidos: 1 }),
      },
      [`PATCH /comunicados/${ID}/leido`]: { cuerpo: recibida({ leido: true }) },
    });
    renderizar('/notificaciones');

    const seccion = within(await screen.findByRole('region', { name: 'Notificaciones de RRHH' }));
    expect(seccion.getByText('Pago de utilidades')).toBeInTheDocument();
    expect(seccion.getByText('(editada)')).toBeInTheDocument();
    expect(seccion.getByText('1 sin leer')).toBeInTheDocument();

    await userEvent.click(seccion.getByRole('button', { name: 'Marcar como leída' }));
    await waitFor(() =>
      expect(llamadas.some((l) => l.clave === `PATCH /comunicados/${ID}/leido`)).toBe(true),
    );
  });

  it('si no hay notificaciones de RRHH, «Avisos» se ve igual que antes', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      'GET /notificaciones': { cuerpo: pagina([], { noLeidas: 0, tamanoPagina: 10 }) },
      'GET /comunicados/recibidos': { cuerpo: pagina([], { noLeidos: 0 }) },
    });
    renderizar('/notificaciones');
    expect(await screen.findByText('Todavía no tienes avisos.')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Notificaciones de RRHH' }),
    ).not.toBeInTheDocument();
  });

  it('otro rol que entra a la gestión de notificaciones va a sus avisos', async () => {
    iniciarSesionComo('TESORERIA');
    simularApi({});
    renderizar('/comunicados');
    expect(screen.getByText(/Esta sección es del Administrador de RRHH/)).toBeInTheDocument();
    // El enlace del texto y el del menú llevan a «Avisos».
    expect(screen.getAllByRole('link', { name: 'Avisos' })).toHaveLength(2);
  });
});
