// Ruta /recuperar-clave: pide el correo para recibir el enlace de cambio de contraseña.
// Diagramas: árbol de React (18), nodo RecuperarClave.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { recuperarClave } from '../api';
import '../empresas.css';

/**
 * Solicitar el enlace para cambiar la contraseña (RF-EMR-04).
 *
 * Pantalla: «Recuperar contraseña». En producción: /recuperar-clave (declarada en
 *   frontend/src/App.tsx:81).
 * Acciones: lo que hace y el recorrido que sigue
 *   enviar(), línea 30: ACC-04.01 «Pedir el enlace para recuperar la clave», POST /api/auth/recuperar-clave
 * Diagramas: árbol de React (18), App > LayoutAcceso > RecuperarClave («pantalla ·
 *   /recuperar-clave»).
 */
export function RecuperarClave() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // El aviso de éxito dice "si el correo está registrado": no revela qué cuentas existen.
  // Secuencia: [ACC-04.01] recorrido «Pedir el enlace para recuperar la clave» (POST
  //   /api/auth/recuperar-clave), paso 1 de 10.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   frontend/src/modules/empresas/paginas/RecuperarClave.tsx:18 (RecuperarClave), donde está el botón o el formulario
  //   Después: ACC-04.02 frontend/src/modules/empresas/api.ts:267 (recuperarClave)
  // Diagramas: árbol de React (18), dentro de App > LayoutAcceso > RecuperarClave.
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
