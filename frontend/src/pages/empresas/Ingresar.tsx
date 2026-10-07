import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { iniciarSesion, obtenerUsuarioActual } from '../../api/auth';
import { ErrorDeApi } from '../../api/cliente';
import './empresas.css';

/** Inicio de sesión con correo y contraseña (RF-EMR-04). */
export function Ingresar() {
  const navegar = useNavigate();
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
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
      navegar(pendiente ? '/consentimiento' : '/');
    } catch (err) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="modulo">
      <h1>Iniciar sesión</h1>
      <form className="formulario" onSubmit={enviar}>
        <label>
          Correo
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            required
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
        </label>
        {error && (
          <p className="mensaje-error" role="alert">
            {error}
          </p>
        )}
        <button className="boton" type="submit" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <Link to="/recuperar-clave">¿Olvidaste tu contraseña?</Link>
      </form>
    </section>
  );
}
