// Ruta /restablecer-clave?token=...: es el enlace que llega por correo desde RecuperarClave.
// Diagramas: árbol de React (18), nodo RestablecerClave.
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { restablecerClave } from '../api';
import { ErrorDeApi } from '../../../shared/api/cliente';
import '../empresas.css';

/**
 * Definir una contraseña nueva con el enlace recibido por correo.
 *
 * Pantalla: «Enlace inválido» / «Nueva contraseña». En producción: /restablecer-clave (declarada en
 *   frontend/src/App.tsx:82).
 * Acciones: lo que hace y el recorrido que sigue
 *   enviar(), línea 39: ACC-05.01 «Cambiar la clave con el enlace», POST /api/auth/restablecer-clave
 * Diagramas: árbol de React (18), App > LayoutAcceso > RestablecerClave («pantalla ·
 *   /restablecer-clave»).
 */
export function RestablecerClave() {
  const [parametros] = useSearchParams();
  // El token llega en la URL del correo; sin él el enlace no sirve.
  const token = parametros.get('token') ?? '';
  const [clave, setClave] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Comprueba que las dos contraseñas coincidan y cambia la clave con el token del enlace; si
   * falla, muestra el error.
   *
   * Secuencia: [ACC-05.01] recorrido «Cambiar la clave con el enlace» (POST
   *   /api/auth/restablecer-clave), paso 1 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   frontend/src/modules/empresas/paginas/RestablecerClave.tsx:19 (RestablecerClave), donde está el botón o el formulario
   *   Después: ACC-05.02 frontend/src/modules/empresas/api.ts:280 (restablecerClave)
   * Diagramas: árbol de React (18), dentro de App > LayoutAcceso > RestablecerClave.
   */
  async function enviar(e: FormEvent) {
    e.preventDefault();
    // La coincidencia se valida en el navegador; el largo mínimo, con minLength y también en la API.
    if (clave !== confirmacion) {
      setError('Las contraseñas no coinciden');
      return;
    }
    setError(null);
    try {
      await restablecerClave(token, clave);
      setListo(true);
    } catch (err) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo cambiar la contraseña');
    }
  }

  // Enlace sin token: se ofrece pedir uno nuevo en lugar de mostrar el formulario.
  if (!token) {
    return (
      <section className="modulo">
        <h1>Enlace inválido</h1>
        <p>
          <Link to="/recuperar-clave">Solicita un enlace nuevo</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="modulo">
      <h1>Nueva contraseña</h1>
      {listo ? (
        <p className="mensaje-ok" role="status">
          Contraseña actualizada. <Link to="/ingresar">Inicia sesión</Link>
        </p>
      ) : (
        <form className="formulario" onSubmit={enviar}>
          <label>
            Contraseña (mínimo 8 caracteres)
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />
          </label>
          <label>
            Repite la contraseña
            <input
              type="password"
              autoComplete="new-password"
              required
              value={confirmacion}
              onChange={(e) => setConfirmacion(e.target.value)}
            />
          </label>
          {error && (
            <p className="mensaje-error" role="alert">
              {error}
            </p>
          )}
          <button className="boton" type="submit">
            Guardar contraseña
          </button>
        </form>
      )}
    </section>
  );
}
