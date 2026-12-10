// Pantalla pública de aceptación de la política de datos. Ingresar.tsx envía aquí al empleado que aún no la acepta.
// Diagramas: árbol de React (18), nodo Consentimiento.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { VERSION_POLITICA_DATOS } from '@alfa/shared';
import { aceptarConsentimiento } from '../api';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { useSesion } from '../useSesion';
import '../empresas.css';

/**
 * Aceptación de la política de protección de datos (RF-EMR-05).
 *
 * Pantalla: «Política de protección de datos». En producción: /consentimiento (declarada en
 *   frontend/src/App.tsx:83).
 * Acciones: lo que hace y el recorrido que sigue
 *   aceptar(), línea 47: ACC-03.01 «Aceptar la política de datos», POST /api/auth/consentimiento
 * Diagramas: árbol de React (18), App > LayoutAcceso > Consentimiento («pantalla ·
 *   /consentimiento»).
 */
export function Consentimiento() {
  const usuario = useSesion();
  const navegar = useNavigate();
  // El botón queda deshabilitado hasta que se marca la casilla.
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sin sesión no se puede registrar el consentimiento: se invita a iniciar sesión.
  if (!usuario) {
    return (
      <section className="modulo">
        <h1>Política de protección de datos</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para continuar.
        </p>
      </section>
    );
  }

  // Tras aceptar se vuelve a "/", que redirige a la pantalla principal del rol.
  // Secuencia: [ACC-03.01] recorrido «Aceptar la política de datos» (POST
  //   /api/auth/consentimiento), paso 1 de 8.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   frontend/src/modules/empresas/paginas/Consentimiento.tsx:21 (Consentimiento), donde está el botón o el formulario
  //   Después: ACC-03.02 frontend/src/modules/empresas/api.ts:311 (aceptarConsentimiento)
  // Diagramas: árbol de React (18), dentro de App > LayoutAcceso > Consentimiento.
  async function aceptar() {
    setError(null);
    try {
      await aceptarConsentimiento(VERSION_POLITICA_DATOS);
      navegar('/');
    } catch (err) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo registrar tu aceptación');
    }
  }

  return (
    <section className="modulo">
      <h1>Política de protección de datos</h1>
      <p>
        Versión {VERSION_POLITICA_DATOS}. Antes de tu primera solicitud necesitamos tu
        consentimiento.
      </p>
      <ul>
        <li>
          ALFA trata tus datos laborales (cédula, cargo, salario, antigüedad) solo para calcular y
          gestionar tus anticipos.
        </li>
        <li>Tus soportes se guardan cifrados y solo los ven tú y el área de RRHH de tu empresa.</li>
        <li>Nadie de otra empresa puede ver tus datos.</li>
        <li>
          Cada consulta o cambio sensible queda registrado en una auditoría que no se puede borrar.
        </li>
      </ul>
      <div className="formulario">
        <label>
          <span>
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />{' '}
            Leí y acepto la política de protección de datos
          </span>
        </label>
        {error && (
          <p className="mensaje-error" role="alert">
            {error}
          </p>
        )}
        <button className="boton" type="button" disabled={!acepto} onClick={aceptar}>
          Aceptar y continuar
        </button>
      </div>
    </section>
  );
}
