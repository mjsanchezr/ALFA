// Marco de las pantallas públicas (sin sesión). Lo usan las rutas de App.tsx: ingresar, recuperar, restablecer, consentimiento y 404.
// Diagramas: árbol de React (18), nodo LayoutAcceso.
import { Outlet } from 'react-router';
import { BellRing, ShieldCheck, Zap } from 'lucide-react';
import { Logo } from './Logo';

/** Pantallas sin sesión (ingresar, recuperar la clave, consentimiento): marca a un lado y el formulario al otro. */
// <Outlet /> es el lugar donde React Router dibuja la pantalla hija de la ruta (el formulario).
// En pantallas angostas la columna de marca se oculta por CSS y se muestra el logo móvil.
// Diagramas: árbol de React (18), App > LayoutAcceso («diseño»).
export function LayoutAcceso() {
  return (
    <div className="acceso">
      <aside className="acceso-marca">
        <Logo tamano={40} lema />
        <div className="acceso-mensaje">
          <h2>Tus anticipos de ley, sin papeles ni semanas de espera.</h2>
          <ul>
            <li>
              <Zap size={18} aria-hidden="true" />
              Solicita en minutos y conoce antes de enviar cuánto te aprueban.
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden="true" />
              Validación automática del Art. 144 de la LOTTT y documentos cifrados.
            </li>
            <li>
              <BellRing size={18} aria-hidden="true" />
              RRHH, Tesorería y Finanzas reciben el aviso justo cuando les toca.
            </li>
          </ul>
        </div>
        <p className="acceso-pie">Ingeniería de Software · Universidad Católica Andrés Bello</p>
      </aside>
      <main className="acceso-contenido">
        <div className="acceso-logo-movil">
          <Logo tamano={40} lema />
        </div>
        <Outlet />
      </main>
    </div>
  );
}
