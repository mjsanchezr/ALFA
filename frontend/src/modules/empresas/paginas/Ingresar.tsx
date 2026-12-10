// Ruta /ingresar: formulario de inicio de sesión, dentro de LayoutAcceso.
// Diagramas: árbol de React (18), nodo Ingresar.
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react';
import { iniciarSesion, obtenerUsuarioActual } from '../api';
import { ErrorDeApi } from '../../../shared/api/cliente';
import '../empresas.css';

/**
 * ============================================================================
 * [PUNTO DE PARTIDA DE TODAS LAS HISTORIAS DE USUARIO - FLUJO BÁSICO (LOGIN)]
 * ============================================================================
 * 1. El usuario abre ALFA sin sesión -> `RutaProtegida.tsx` lo trae a `/ingresar` (este archivo).
 * 2. Escribe su correo y clave y presiona "Ingresar" -> dispara `enviar(e)` abajo.
 * 3. `iniciarSesion(email, clave)` SALTA A: `frontend/src/modules/empresas/api.ts` (POST /api/auth/login)
 *    -> Backend: `backend/src/app.ts` -> `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`/login`)
 *    -> Servicio: `backend/src/modules/empresas/servicios/servicio-autenticacion.ts` (`iniciarSesion`).
 * 4. Con el JWT guardado, `navegar('/')` SALTA A: `frontend/src/App.tsx` (`InicioSegunRol`)
 *    -> consulta `inicioDeRol(usuario.rol)` en `frontend/src/shared/componentes/navegacion.ts`:
 *       - TESORERIA        -> `/solicitudes` (`frontend/src/modules/solicitudes/paginas/Solicitudes.tsx`) [HU 1: Pagar solicitud]
 *       - FINANZAS         -> `/consultas`   (`frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx`) [HU 2: Consultar solicitudes]
 *       - ADMIN_RRHH       -> `/solicitudes` y desde el menú lateral (`Layout.tsx`) salta a:
 *                             * `/consultas`   (`ConsultarSolicitudes.tsx`) [HU 2: Consultar solicitudes]
 *                             * `/comunicados` (`frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx`) [HU 3 y HU 4: Modificar/Eliminar notificación]
 *                             * `/empleados`   (`frontend/src/modules/empleados/paginas/Empleados.tsx` -> `GestionEmpleados.tsx`) [HU 5 y HU 6: Modificar/Eliminar empleado]
 *                             * `/empresas`    (`frontend/src/modules/empresas/paginas/Empresas.tsx` -> `MiEmpresa.tsx`) [Consultar empresa]
 *       - ADMIN_PLATAFORMA -> `/empresas`    (`Empresas.tsx` -> `AdministrarEmpresas.tsx`) [HU 7 y HU 8: Modificar/Eliminar empresa]
 *       - EMPLEADO         -> `/solicitudes` (`Solicitudes.tsx`, tras aceptar `/consentimiento` la primera vez)
 * ============================================================================
 */
/**
 * Inicio de sesión con correo y contraseña (RF-EMR-04). Es la entrada única a ALFA.
 *
 * Pantalla: «Iniciar sesión». En producción: /ingresar (declarada en frontend/src/App.tsx:73).
 * Acciones: lo que hace y el recorrido que sigue
 *   enviar(), línea 64: ACC-01.01 «Iniciar sesión», POST /api/auth/login
 *   enviar(), línea 64: ACC-02.01 «Leer los datos del usuario con sesión», GET /api/auth/yo
 * Diagramas: árbol de React (18), App > LayoutAcceso > SoloSinSesion > Ingresar («pantalla ·
 *   /ingresar»).
 */
export function Ingresar() {
  const navegar = useNavigate();
  // Dirección a la que el usuario quería ir antes de que RutaProtegida lo mandara a ingresar.
  const desde = (useLocation().state as { desde?: string } | null)?.desde;
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Evita enviar dos veces el formulario mientras la API responde.
  const [enviando, setEnviando] = useState(false);

  /**
   * Inicia sesión con el correo y la contraseña. Al empleado que aún no acepta la política de datos
   * lo lleva al consentimiento; a los demás, a la página de donde venían o al inicio.
   *
   * Secuencia: [ACC-01.01] recorrido «Iniciar sesión» (POST /api/auth/login), paso 1 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   frontend/src/modules/empresas/paginas/Ingresar.tsx:42 (Ingresar), donde está el botón o el formulario
   *   Después: ACC-01.02 frontend/src/modules/empresas/api.ts:224 (iniciarSesion)
   *   También es [ACC-02.01] «Leer los datos del usuario con sesión».
   * Diagramas: árbol de React (18), dentro de App > LayoutAcceso > SoloSinSesion > Ingresar.
   */
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      // [FLUJO BÁSICO - PASO 1] SALTA A: `frontend/src/modules/empresas/api.ts` -> función `iniciarSesion(email, clave)`
      const usuario = await iniciarSesion(email, clave);
      // RF-EMR-05: el empleado acepta la política de datos antes de su primera solicitud.
      // Si es EMPLEADO, consulta GET /api/auth/yo (`obtenerUsuarioActual` en `empresas/api.ts`).
      const pendiente =
        usuario.rol === 'EMPLEADO' && !(await obtenerUsuarioActual()).consentimientoAceptado;
      // [FLUJO BÁSICO - PASO 2] Si todo salió bien, navega a "/" -> SALTA A: `frontend/src/App.tsx` (`InicioSegunRol`),
      // que usa `inicioDeRol(usuario.rol)` en `frontend/src/shared/componentes/navegacion.ts` para abrir la interfaz del rol.
      // replace: así Atrás no devuelve al formulario de ingreso. Si no hay dirección previa se va a "/", que redirige según el rol.
      navegar(pendiente ? '/consentimiento' : (desde ?? '/'), { replace: true });
    } catch (err) {
      // Se muestra el mensaje de la API (por ejemplo, credenciales incorrectas) o uno genérico si no hubo conexión.
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA');
      // Solo se reactiva el botón si falló; si todo salió bien la pantalla se abandona.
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
        {/* Recuperar la clave se resuelve en otra pantalla pública. */}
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
