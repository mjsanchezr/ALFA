import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { LayoutAcceso } from './components/LayoutAcceso';
import { inicioDeRol } from './components/navegacion';
import { RutaProtegida } from './components/RutaProtegida';
import { Empleados } from './pages/empleados/Empleados';
import { Consentimiento } from './pages/empresas/Consentimiento';
import { Empresas } from './pages/empresas/Empresas';
import { Ingresar } from './pages/empresas/Ingresar';
import { RecuperarClave } from './pages/empresas/RecuperarClave';
import { RestablecerClave } from './pages/empresas/RestablecerClave';
import { useSesion } from './pages/empresas/useSesion';
import { NoEncontrado } from './pages/NoEncontrado';
import { DashboardReportes } from './pages/notificaciones/DashboardReportes';
import { Notificaciones } from './pages/notificaciones/Notificaciones';
import { NotificacionesRrhh } from './pages/notificaciones/NotificacionesRrhh';
import { ConsultarSolicitudes } from './pages/solicitudes/ConsultarSolicitudes';
import { DetalleSolicitud } from './pages/solicitudes/DetalleSolicitud';
import { NuevaSolicitud } from './pages/solicitudes/NuevaSolicitud';
import { Solicitudes } from './pages/solicitudes/Solicitudes';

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
        <Route index element={<InicioSegunRol />} />
        <Route path="solicitudes" element={<Solicitudes />} />
        <Route path="solicitudes/nueva" element={<NuevaSolicitud />} />
        <Route path="solicitudes/:id" element={<DetalleSolicitud />} />
        <Route path="consultas" element={<ConsultarSolicitudes />} />
        <Route path="empresas" element={<Empresas />} />
        <Route path="empleados" element={<Empleados />} />
        <Route path="notificaciones" element={<Notificaciones />} />
        <Route path="reportes" element={<DashboardReportes />} />
        <Route path="comunicados" element={<NotificacionesRrhh />} />
      </Route>
      <Route element={<LayoutAcceso />}>
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
