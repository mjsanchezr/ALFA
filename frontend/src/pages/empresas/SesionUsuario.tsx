import { Link, useNavigate } from 'react-router';
import { ETIQUETA_ROL } from '@alfa/shared';
import { cerrarSesion } from '../../api/auth';
import { useSesion } from './useSesion';
import './empresas.css';

/** Indicador de sesión en la barra superior: ingresar o salir. */
export function SesionUsuario() {
  const usuario = useSesion();
  const navegar = useNavigate();

  if (!usuario) {
    return (
      <div className="sesion">
        <Link to="/ingresar">Iniciar sesión</Link>
      </div>
    );
  }
  return (
    <div className="sesion">
      <span>
        {usuario.email} · {ETIQUETA_ROL.GRANDE[usuario.rol]}
      </span>
      <button
        type="button"
        className="boton boton-secundario"
        onClick={() => {
          cerrarSesion();
          navegar('/');
        }}
      >
        Salir
      </button>
    </div>
  );
}
