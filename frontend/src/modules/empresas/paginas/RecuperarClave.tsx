// Ruta /recuperar-clave: pide el correo para recibir el enlace de cambio de contraseña.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { recuperarClave } from '../api';
import '../empresas.css';

/** Solicitar el enlace para cambiar la contraseña (RF-EMR-04). */
export function RecuperarClave() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // El aviso de éxito dice "si el correo está registrado": no revela qué cuentas existen.
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await recuperarClave(email);
      setEnviado(true);
    } catch {
      setError('No se pudo enviar la solicitud. Intenta de nuevo.');
    }
  }

  return (
    <section className="modulo">
      <h1>Recuperar contraseña</h1>
      {enviado ? (
        <p className="mensaje-ok" role="status">
          Si el correo está registrado, recibirás un enlace para definir una nueva contraseña.
        </p>
      ) : (
        <form className="formulario" onSubmit={enviar}>
          <label>
            Correo
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && (
            <p className="mensaje-error" role="alert">
              {error}
            </p>
          )}
          <button className="boton" type="submit">
            Enviar enlace
          </button>
        </form>
      )}
      <p>
        <Link to="/ingresar">Volver a iniciar sesión</Link>
      </p>
    </section>
  );
}
