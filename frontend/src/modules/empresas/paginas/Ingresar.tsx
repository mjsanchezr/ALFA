import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react';
import { iniciarSesion, obtenerUsuarioActual } from '../api-autenticacion';
import { ErrorDeApi } from '../../../shared/api/cliente';
import '../empresas.css';

/** Inicio de sesión con correo y contraseña (RF-EMR-04). Es la entrada única a ALFA. */
export function Ingresar() {
  const navegar = useNavigate();
  const desde = (useLocation().state as { desde?: string } | null)?.desde;
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const usuario = await iniciarSesion(email, clave);
      // RF-EMR-05: el empleado acepta la política de datos antes de su primera solicitud.
      const pendiente =
        usuario.rol === 'EMPLEADO' && !(await obtenerUsuarioActual()).consentimientoAceptado;
      navegar(pendiente ? '/consentimiento' : (desde ?? '/'), { replace: true });
    } catch (err) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA');
      setEnviando(false);
    }
  }

  return (
    <section className="modulo tarjeta-acceso">
      <h1>Iniciar sesión</h1>
      <p className="subtitulo">Ingresa con el correo que te dio tu empresa.</p>
      <form className="formulario" onSubmit={enviar}>
        <label>
          Correo
          <span className="campo-icono">
            <Mail size={18} aria-hidden="true" />
            <input
              type="email"
              autoComplete="username"
              placeholder="nombre@empresa.com"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </span>
        </label>
        <label>
          Contraseña
          <span className="campo-icono">
            <Lock size={18} aria-hidden="true" />
            <input
              type={verClave ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />
            <button
              type="button"
              className="boton-ver-clave"
              aria-label={verClave ? 'Ocultar la clave' : 'Mostrar la clave'}
              aria-pressed={verClave}
              onClick={() => setVerClave((v) => !v)}
            >
              {verClave ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        <div className="fila-enlace">
          <Link to="/recuperar-clave">¿Olvidaste tu contraseña?</Link>
        </div>
        {error && (
          <p className="mensaje-error" role="alert">
            {error}
          </p>
        )}
        <button className="boton boton-grande" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <LoaderCircle size={18} className="girando" aria-hidden="true" /> Ingresando…
            </>
          ) : (
            <>
              Ingresar <ArrowRight size={18} aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </section>
  );
}
