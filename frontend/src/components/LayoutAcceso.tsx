import { Outlet } from 'react-router';
import { BellRing, ShieldCheck, Zap } from 'lucide-react';
import { Logo } from './Logo';

/** Pantallas sin sesión (ingresar, recuperar la clave, consentimiento): marca a un lado y el formulario al otro. */
export function LayoutAcceso() {
  return (
    <div className="acceso">
      <aside className="acceso-marca">
        <Logo tamano={44} lema claro />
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
