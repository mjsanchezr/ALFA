/**
 * Marco de todas las pantallas con sesión: el menú, la tarjeta del usuario y el contenido.
 *
 * El mismo HTML sirve para la computadora y para el teléfono; solo cambia el CSS (estilos.css):
 * - Desde 1024 px: barra lateral fija a la izquierda con el logo, el menú y, abajo, el usuario y «Salir».
 * - En el teléfono y la tableta: una barra arriba con el logo y «Salir», y el menú como barra de
 *   navegación fija abajo (sin menú de hamburguesa), al alcance del pulgar.
 * Lo usa App.tsx como ruta padre de todas las pantallas protegidas; cada pantalla se dibuja en <Outlet />.
 *
 * Diagramas: árbol de React (18), nodo Layout.
 */
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut } from 'lucide-react';
import { ETIQUETA_ROL } from '@alfa/shared';
import { cerrarSesion } from '../../modules/empresas/api';
import { useSesion } from '../../modules/empresas/useSesion';
import { Logo } from './Logo';
import { MENU_POR_ROL, type ItemMenu } from './navegacion';

/**
 * Iniciales para el avatar a partir del correo: «ana.perez@…» → «AP».
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/shared/componentes/Layout.tsx:40 (Layout)
 */
const iniciales = (email: string) =>
  email
    .split('@')[0]
    .split(/[.\-_]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

/**
 * Aplicación con sesión: menú (lateral o inferior según el ancho), usuario y contenido.
 *
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout («diseño»).
 */
export function Layout() {
  const usuario = useSesion();
  const navegar = useNavigate();
  const { pathname } = useLocation();

  // [FLUJO BÁSICO - MENÚ LATERAL] Toma las opciones del rol desde `MENU_POR_ROL` en `shared/componentes/navegacion.ts`.
  // Al hacer clic en cualquier `<Link to={item.ruta}>` de abajo -> React Router cambia la ruta en `App.tsx` y dibuja la pantalla en `<Outlet />`.
  // Cada rol ve solo sus opciones (navegacion.ts); sin sesión no hay menú.
  const items = usuario ? MENU_POR_ROL[usuario.rol] : [];

  // Una opción está activa en su ruta exacta y en sus subrutas (/empleados/123), salvo
  // «Solicitudes», que no debe encenderse en /solicitudes/nueva (esa es otra opción del menú);
  // `tambien` agrega rutas extra, como el detalle de una solicitud.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/shared/componentes/Layout.tsx:40 (Layout)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout.
  const activo = (item: ItemMenu) =>
    pathname === item.ruta ||
    (item.ruta !== '/solicitudes' && pathname.startsWith(`${item.ruta}/`)) ||
    !!item.tambien?.(pathname);

  /**
   * Borra el token y el usuario guardados y vuelve al inicio de sesión.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/shared/componentes/Layout.tsx:40 (Layout)
   *   Después: frontend/src/modules/empresas/api.ts:247 (cerrarSesion)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout.
   */
  function salir() {
    cerrarSesion();
    navegar('/ingresar');
  }

  return (
    <div className="app">
      {/* Solo en el teléfono: barra superior con el logo («Salir» se acomoda a su derecha). */}
      <header className="barra-movil">
        <Link to="/" className="enlace-logo" aria-label="ALFA, inicio">
          <Logo tamano={30} />
        </Link>
      </header>

      <aside id="barra-lateral" className="barra-lateral" aria-label="Menú principal">
        <div className="barra-lateral-cabecera">
          <Link to="/" className="enlace-logo" aria-label="ALFA, inicio">
            <Logo tamano={34} lema />
          </Link>
        </div>

        {/* El menú: en la computadora es una lista vertical; en el teléfono, la barra inferior. */}
        <nav aria-label="Módulos" className="menu-lateral">
          <ul>
            {items.map((item) => {
              const Icono = item.icono;
              const esActivo = activo(item);
              return (
                <li key={item.ruta}>
                  <Link
                    to={item.ruta}
                    className={esActivo ? 'active' : undefined}
                    aria-current={esActivo ? 'page' : undefined}
                  >
                    <Icono size={20} strokeWidth={2} aria-hidden="true" />
                    {/* El nombre completo es el que leen los lectores de pantalla. En el teléfono
                        se esconde a la vista y se muestra el corto, que cabe bajo el ícono. */}
                    <span className="texto-largo">{item.titulo}</span>
                    {item.corto && (
                      <span className="texto-corto" aria-hidden="true">
                        {item.corto}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Quién tiene la sesión abierta y el botón para cerrarla. En el teléfono quedan solo el
            avatar y «Salir», arriba a la derecha. */}
        {usuario && (
          <div className="tarjeta-usuario">
            <span className="avatar" aria-hidden="true">
              {iniciales(usuario.email)}
            </span>
            <span className="tarjeta-usuario-datos">
              <span className="tarjeta-usuario-correo" title={usuario.email}>
                {usuario.email}
              </span>
              <span className="tarjeta-usuario-rol">{ETIQUETA_ROL.GRANDE[usuario.rol]}</span>
            </span>
            <button type="button" className="boton-salir" onClick={salir} title="Cerrar sesión">
              <LogOut size={17} aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        )}
      </aside>

      {/* Aquí se dibuja la pantalla de la ruta actual. */}
      <main className="contenido">
        <Outlet />
      </main>
    </div>
  );
}
