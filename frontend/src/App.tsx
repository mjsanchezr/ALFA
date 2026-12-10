// Tabla de rutas de la aplicación: qué pantalla se muestra en cada dirección y con qué marco (layout).
// Diagramas: árbol de React (18), nodos InicioSegunRol, SoloSinSesion, App.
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
// [FLUJO BÁSICO - REDIRECCIÓN POST-LOGIN] Viene desde `Ingresar.tsx` tras un login exitoso.
// Llama a `inicioDeRol(usuario.rol)` -> SALTA A: `frontend/src/shared/componentes/navegacion.ts`
// y luego renderiza una de las rutas protegidas de abajo dentro de `Layout.tsx`.
// Pantalla: en producción es / (declarada en frontend/src/App.tsx:94).
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > InicioSegunRol («guardia · /»).
function InicioSegunRol() {
  const usuario = useSesion();
  return <Navigate to={usuario ? inicioDeRol(usuario.rol) : '/ingresar'} replace />;
}

/**
 * Con sesión, ya no se muestra el formulario de ingreso: se va a la pantalla del rol.
 *
 * Diagramas: árbol de React (18), App > LayoutAcceso > SoloSinSesion («guardia»).
 */
function SoloSinSesion({ children }: { children: React.ReactNode }) {
  const usuario = useSesion();
  return usuario ? <Navigate to={inicioDeRol(usuario.rol)} replace /> : children;
}

/**
 * Rutas de ALFA, en tres grupos:
 * 1. Públicas (LayoutAcceso): ingresar, recuperar/restablecer la clave y consentimiento de datos.
 * 2. Protegidas (RutaProtegida + Layout): requieren sesión; cada rol llega a las suyas desde el menú.
 * 3. Cualquier otra dirección: página 404.
 *
 * Rutas: cada dirección de producción y el archivo de su pantalla
 *   /ingresar                   frontend/src/modules/empresas/paginas/Ingresar.tsx:42 (Ingresar)
 *   /recuperar-clave            frontend/src/modules/empresas/paginas/RecuperarClave.tsx:18 (RecuperarClave)
 *   /restablecer-clave          frontend/src/modules/empresas/paginas/RestablecerClave.tsx:19 (RestablecerClave)
 *   /consentimiento             frontend/src/modules/empresas/paginas/Consentimiento.tsx:21 (Consentimiento)
 *   /                           frontend/src/App.tsx:29 (InicioSegunRol)
 *   /solicitudes                frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:73 (Solicitudes)
 *   /solicitudes/nueva          frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:40 (NuevaSolicitud)
 *   /solicitudes/:id            frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   /consultas                  frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   /empresas                   frontend/src/modules/empresas/paginas/Empresas.tsx:19 (Empresas)
 *   /empleados                  frontend/src/modules/empleados/paginas/Empleados.tsx:25 (Empleados)
 *   /notificaciones             frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones)
 *   /comunicados                frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh)
 *   (cualquier otra dirección)  frontend/src/shared/paginas/NoEncontrado.tsx:13 (NoEncontrado)
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/main.tsx:17 (al cargar el archivo)
 * Diagramas: árbol de React (18), App («raíz»).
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
        {/* [MAPA DE INTERFACES DEL FRONTEND - CADA RUTA MONTA SU COMPONENTE EN <Outlet /> DE Layout.tsx] */}
        <Route index element={<InicioSegunRol />} />
        {/* /solicitudes -> Solicitudes.tsx (Bandeja de Empleado, RRHH, Tesorería o Finanzas) */}
        <Route path="solicitudes" element={<Solicitudes />} />
        {/* /solicitudes/nueva -> NuevaSolicitud.tsx (Crear solicitud - Empleado) */}
        <Route path="solicitudes/nueva" element={<NuevaSolicitud />} />
        {/* /solicitudes/:id -> DetalleSolicitud.tsx (HU 1 Sprint 2: Pagar solicitud + Constancia PDF - Tesorería) */}
        <Route path="solicitudes/:id" element={<DetalleSolicitud />} />
        {/* /consultas -> ConsultarSolicitudes.tsx (HU 2 Sprint 2: Consultar solicitudes + Totales + Tiempos + Excel) */}
        <Route path="consultas" element={<ConsultarSolicitudes />} />
        {/* /empresas -> Empresas.tsx -> AdministrarEmpresas.tsx (HU 7 y HU 8 Sprint 2: Modificar/Eliminar empresa - Plataforma) o MiEmpresa.tsx (RRHH) */}
        <Route path="empresas" element={<Empresas />} />
        {/* /empleados -> Empleados.tsx -> GestionEmpleados.tsx (HU 5 y HU 6 Sprint 2: Modificar/Eliminar empleado - RRHH) o MiInformacion.tsx (Empleado) */}
        <Route path="empleados" element={<Empleados />} />
        {/* /notificaciones -> Notificaciones.tsx (Bandeja de avisos del usuario + ComunicadosRecibidos.tsx) */}
        <Route path="notificaciones" element={<Notificaciones />} />
        {/* El dashboard de reportes se quitó en el Sprint 2: los enlaces viejos llevan a Consultar solicitudes. */}
        <Route path="reportes" element={<Navigate to="/consultas" replace />} />
        {/* /comunicados -> NotificacionesRrhh.tsx (HU 3 y HU 4 Sprint 2: Modificar/Eliminar notificación de RRHH al personal) */}
        <Route path="comunicados" element={<NotificacionesRrhh />} />
      </Route>
      <Route element={<LayoutAcceso />}>
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
