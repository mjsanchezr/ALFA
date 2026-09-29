import { NavLink, Outlet } from 'react-router';
import { MODULOS } from '../modulos';
import { SesionUsuario } from '../pages/empresas/SesionUsuario';

export function Layout() {
  return (
    <div className="app">
      <header className="barra">
        <NavLink to="/" className="marca" aria-label="ALFA, inicio">
          <span className="marca-logo" aria-hidden="true">
            A
          </span>
          <span className="marca-nombre">ALFA</span>
        </NavLink>
        <nav aria-label="Módulos">
          <ul className="menu">
            {MODULOS.map((m) => (
              <li key={m.codigo}>
                <NavLink to={m.ruta}>{m.titulo}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <SesionUsuario />
      </header>
      <main className="contenido">
        <Outlet />
      </main>
      <footer className="pie">
        ALFA — Adelanto de Liquidez Fácil y Anticipado · Ingeniería de Software, UCAB
      </footer>
    </div>
  );
}
