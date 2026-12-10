// Tabla de rutas de la aplicación: qué pantalla se muestra en cada dirección y con qué marco (layout).
import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './shared/componentes/Layout';
import { LayoutAcceso } from './shared/componentes/LayoutAcceso';
import { inicioDeRol } from './shared/componentes/navegacion';
import { RutaProtegida } from './shared/componentes/RutaProtegida';
import { Empleados } from './modules/empleados/paginas/Empleados';
import { Consentimiento } from './modules/empresas/paginas/Consentimiento';
import { Empresas } from './modules/empresas/paginas/Empresas';
import { Ingresar } from './modules/empresas/paginas/Ingresar';
import { RecuperarClave } from './modules/empresas/paginas/RecuperarClave';
import { RestablecerClave } from './modules/empresas/paginas/RestablecerClave';
import { useSesion } from './modules/empresas/useSesion';
import { NoEncontrado } from './shared/paginas/NoEncontrado';
import { Notificaciones } from './modules/notificaciones/paginas/Notificaciones';
import { NotificacionesRrhh } from './modules/notificaciones/paginas/NotificacionesRrhh';
import { ConsultarSolicitudes } from './modules/solicitudes/paginas/ConsultarSolicitudes';
import { DetalleSolicitud } from './modules/solicitudes/paginas/DetalleSolicitud';
import { NuevaSolicitud } from './modules/solicitudes/paginas/NuevaSolicitud';
import { Solicitudes } from './modules/solicitudes/paginas/Solicitudes';

/** "/" abre la pantalla principal del rol (o el inicio de sesión, si no hay sesión). */
function InicioSegunRol() {
  const usuario = useSesion();
  return <Navigate to={usuario ? inicioDeRol(usuario.rol) : '/ingresar'} replace />;
}

/** Con sesión, ya no se muestra el formulario de ingreso: se va a la pantalla del rol. */
function SoloSinSesion({ children }: { children: React.ReactNode }) {
  const usuario = useSesion();
  return usuario ? <Navigate to={inicioDeRol(usuario.rol)} replace /> : children;
}

/**
 * Rutas de ALFA, en tres grupos:
 * 1. Públicas (LayoutAcceso): ingresar, recuperar/restablecer la clave y consentimiento de datos.
 * 2. Protegidas (RutaProtegida + Layout): requieren sesión; cada rol llega a las suyas desde el menú.
 * 3. Cualquier otra dirección: página 404.
 */
export function App() {
  return (
    <Routes>
      <Route element={<LayoutAcceso />}>
        <Route
          path="ingresar"
          element={
            <SoloSinSesion>
              <Ingresar />
            </SoloSinSesion>
          }
        />
        <Route path="recuperar-clave" element={<RecuperarClave />} />
        <Route path="restablecer-clave" element={<RestablecerClave />} />
        <Route path="consentimiento" element={<Consentimiento />} />
      </Route>
      <Route
        element={
          <RutaProtegida>
            <Layout />
          </RutaProtegida>
        }
      >
        {/* La raíz "/" solo redirige a la pantalla principal del rol. */}
        <Route index element={<InicioSegunRol />} />
        <Route path="solicitudes" element={<Solicitudes />} />
        <Route path="solicitudes/nueva" element={<NuevaSolicitud />} />
        <Route path="solicitudes/:id" element={<DetalleSolicitud />} />
        <Route path="consultas" element={<ConsultarSolicitudes />} />
        <Route path="empresas" element={<Empresas />} />
        <Route path="empleados" element={<Empleados />} />
        <Route path="notificaciones" element={<Notificaciones />} />
        {/* El dashboard de reportes se quitó en el Sprint 2: los enlaces viejos llevan a Consultar solicitudes. */}
        <Route path="reportes" element={<Navigate to="/consultas" replace />} />
        <Route path="comunicados" element={<NotificacionesRrhh />} />
      </Route>
      <Route element={<LayoutAcceso />}>
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
