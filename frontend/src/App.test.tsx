// Pruebas del armazón de la aplicación: entrada única, redirecciones por sesión y menú de cada rol.
// Qué prueba: shared/src/index.ts, frontend/src/App.tsx, frontend/src/modules/empresas/api.ts,
//   frontend/src/shared/componentes/navegacion.ts.
// Las pantallas se montan con una API vacía; aquí solo importa el marco (rutas, Layout y navegación).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Rol, Usuario } from '@alfa/shared';
import { App } from './App';
import { cerrarSesion, usuarioEnSesion } from './modules/empresas/api';
import { MENU_POR_ROL, inicioDeRol } from './shared/componentes/navegacion';

/** Monta la aplicación completa en la ruta indicada, con un router en memoria. */
function renderizar(ruta = '/') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
}

/** Deja una sesión guardada en sessionStorage como si el usuario ya hubiera ingresado con ese rol. */
function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: 'u1',
    empresaId: rol === 'ADMIN_PLATAFORMA' ? null : 'e1',
    empleadoId: rol === 'EMPLEADO' ? 'emp1' : null,
    email: 'ana.perez@industrias.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

beforeEach(() => {
  // Las pantallas piden sus datos al montarse; aquí solo importa el armazón.
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            datos: [],
            total: 0,
            pagina: 1,
            tamanoPagina: 20,
            noLeidas: 0,
            porEstado: [],
            porTipo: [],
          }),
          { status: 200 },
        ),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  cerrarSesion();
});

// Menú lateral de módulos, para comprobar qué opciones ve cada rol.
const menu = () => within(screen.getByRole('navigation', { name: 'Módulos' }));

describe('App: entrada única y navegación por rol', () => {
  it('sin sesión, la raíz abre el inicio de sesión con el logo', () => {
    renderizar('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toBeInTheDocument();
    expect(screen.getAllByText('ALFA').length).toBeGreaterThan(0);
  });

  it('sin sesión, cualquier pantalla lleva al inicio de sesión', () => {
    renderizar('/reportes');
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('el botón del ojo muestra y oculta la contraseña', async () => {
    renderizar('/ingresar');
    const clave = screen.getByLabelText('Contraseña');
    expect(clave).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar la clave' }));
    expect(clave).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar la clave' }));
    expect(clave).toHaveAttribute('type', 'password');
  });

  it.each([
    ['EMPLEADO', 'Mis solicitudes'],
    ['ADMIN_RRHH', 'Bandeja de RRHH'],
    ['FINANZAS', 'Consultar solicitudes'],
    ['ADMIN_PLATAFORMA', 'Empresas cliente'],
  ] as const)('con sesión, %s abre su pantalla principal', async (rol, titulo) => {
    iniciarSesionComo(rol);
    renderizar('/');
    expect(await screen.findByRole('heading', { level: 1, name: titulo })).toBeInTheDocument();
    expect(inicioDeRol(rol)).toBe(MENU_POR_ROL[rol][0].ruta);
  });

  it('con sesión, el formulario de ingreso lleva directo a la pantalla del rol', async () => {
    iniciarSesionComo('EMPLEADO');
    renderizar('/ingresar');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mis solicitudes' }),
    ).toBeInTheDocument();
  });

  it('la barra lateral muestra solo lo que le toca a cada rol', () => {
    iniciarSesionComo('EMPLEADO');
    const { unmount } = renderizar('/solicitudes');
    for (const titulo of ['Mis solicitudes', 'Nueva solicitud', 'Mi información', 'Avisos']) {
      expect(menu().getByRole('link', { name: titulo })).toBeInTheDocument();
    }
    expect(menu().queryByRole('link', { name: 'Empleados' })).not.toBeInTheDocument();
    expect(menu().queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(menu().getByRole('link', { name: 'Mis solicitudes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    unmount();
    cerrarSesion();

    iniciarSesionComo('TESORERIA');
    renderizar('/solicitudes');
    expect(
      menu()
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Pagos', 'Avisos']);
  });

  it('el detalle de una solicitud marca "Solicitudes" como activo en el menú', () => {
    iniciarSesionComo('ADMIN_RRHH');
    renderizar('/solicitudes/abc');
    expect(menu().getByRole('link', { name: 'Solicitudes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  // En el teléfono el menú es una barra inferior siempre visible: no hay botón de hamburguesa.
  it('el menú siempre está a la vista, sin hamburguesa, y muestra al usuario', () => {
    iniciarSesionComo('ADMIN_RRHH');
    renderizar('/empleados');
    expect(screen.queryByRole('button', { name: 'Abrir el menú' })).not.toBeInTheDocument();
    expect(menu().getAllByRole('link')).toHaveLength(6);
    expect(screen.getByText('ana.perez@industrias.demo')).toBeInTheDocument();
    expect(screen.getByText('Administrador de RRHH')).toBeInTheDocument();
  });

  // El nombre corto («Personal») es solo visual: el lector de pantalla dice el completo.
  it('en la barra inferior el nombre corto no cambia el nombre accesible de la opción', () => {
    iniciarSesionComo('ADMIN_RRHH');
    renderizar('/empleados');
    const empleados = menu().getByRole('link', { name: 'Empleados' });
    expect(empleados).toHaveAttribute('aria-current', 'page');
    expect(within(empleados).getByText('Personal')).toHaveAttribute('aria-hidden', 'true');
  });

  it('Salir cierra la sesión y vuelve al inicio de sesión', async () => {
    iniciarSesionComo('FINANZAS');
    renderizar('/reportes');
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }));
    expect(usuarioEnSesion()).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('/reportes ya no existe: los enlaces viejos llevan a Consultar solicitudes', async () => {
    iniciarSesionComo('FINANZAS');
    renderizar('/reportes');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Consultar solicitudes' }),
    ).toBeInTheDocument();
  });

  it('muestra 404 en rutas desconocidas', () => {
    renderizar('/no-existe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Página no encontrada');
  });
});
