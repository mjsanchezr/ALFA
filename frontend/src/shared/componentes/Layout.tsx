import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut, Menu, X } from 'lucide-react';
import { ETIQUETA_ROL } from '@alfa/shared';
import { cerrarSesion } from '../../modules/empresas/api-autenticacion';
import { useSesion } from '../../modules/empresas/useSesion';
import { Logo } from './Logo';
import { MENU_POR_ROL, type ItemMenu } from './navegacion';

const iniciales = (email: string) =>
  email
    .split('@')[0]
    .split(/[.\-_]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

/** Aplicación con sesión: barra lateral (menú deslizable en el celular) y el contenido. */
export function Layout() {
  const usuario = useSesion();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  // El menú del celular queda abierto solo en la ruta donde se abrió: al navegar se cierra solo.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const menuAbierto = abiertoEn === pathname;
  const setMenuAbierto = (abrir: boolean) => setAbiertoEn(abrir ? pathname : null);

  // Con Escape también se cierra.
  useEffect(() => {
    if (!menuAbierto) return;
    const alPresionar = (e: KeyboardEvent) => e.key === 'Escape' && setAbiertoEn(null);
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [menuAbierto]);

  const items = usuario ? MENU_POR_ROL[usuario.rol] : [];
  const activo = (item: ItemMenu) =>
    pathname === item.ruta ||
    (item.ruta !== '/solicitudes' && pathname.startsWith(`${item.ruta}/`)) ||
    !!item.tambien?.(pathname);

  function salir() {
    cerrarSesion();
    navegar('/ingresar');
  }

  return (
    <div className={`app${menuAbierto ? ' app-menu-abierto' : ''}`}>
      <header className="barra-movil">
        <button
          type="button"
          className="boton-icono"
          aria-label="Abrir el menú"
          aria-expanded={menuAbierto}
          aria-controls="barra-lateral"
          onClick={() => setMenuAbierto(true)}
        >
          <Menu size={22} />
        </button>
        <Link to="/" className="enlace-logo" aria-label="ALFA, inicio">
          <Logo tamano={30} />
        </Link>
      </header>

      <div className="velo" aria-hidden="true" onClick={() => setMenuAbierto(false)} />

      <aside id="barra-lateral" className="barra-lateral" aria-label="Menú principal">
        <div className="barra-lateral-cabecera">
          <Link to="/" className="enlace-logo" aria-label="ALFA, inicio">
            <Logo tamano={36} lema claro />
          </Link>
          <button
            type="button"
            className="boton-icono boton-cerrar-menu"
            aria-label="Cerrar el menú"
            onClick={() => setMenuAbierto(false)}
          >
            <X size={20} />
          </button>
        </div>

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
                    <Icono size={19} strokeWidth={2} aria-hidden="true" />
                    <span>{item.titulo}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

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

      <main className="contenido">
        <Outlet />
      </main>
    </div>
  );
}
