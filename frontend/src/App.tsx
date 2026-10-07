import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { MODULOS } from './modulos';
import { Inicio } from './pages/Inicio';
import { Empleados } from './pages/empleados/Empleados';
import { Consentimiento } from './pages/empresas/Consentimiento';
import { Empresas } from './pages/empresas/Empresas';
import { Ingresar } from './pages/empresas/Ingresar';
import { RecuperarClave } from './pages/empresas/RecuperarClave';
import { RestablecerClave } from './pages/empresas/RestablecerClave';
import { ModuloPendiente } from './pages/ModuloPendiente';
import { NoEncontrado } from './pages/NoEncontrado';
import { DashboardReportes } from './pages/notificaciones/DashboardReportes';
import { Notificaciones } from './pages/notificaciones/Notificaciones';
import { DetalleSolicitud } from './pages/solicitudes/DetalleSolicitud';
import { NuevaSolicitud } from './pages/solicitudes/NuevaSolicitud';
import { Solicitudes } from './pages/solicitudes/Solicitudes';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="ingresar" element={<Ingresar />} />
        <Route path="recuperar-clave" element={<RecuperarClave />} />
        <Route path="restablecer-clave" element={<RestablecerClave />} />
        <Route path="consentimiento" element={<Consentimiento />} />
        {MODULOS.map((m) => (
          <Route
            key={m.codigo}
            path={m.ruta}
            element={
              m.codigo === 'CU-02' ? (
                <Empresas />
              ) : m.codigo === 'CU-03' ? (
                <Empleados />
              ) : m.codigo === 'CU-01' ? (
                <Solicitudes />
              ) : m.codigo === 'CU-04' ? (
                <Notificaciones />
              ) : (
                <ModuloPendiente modulo={m} />
              )
            }
          />
        ))}
        <Route path="reportes" element={<DashboardReportes />} />
        <Route path="solicitudes/nueva" element={<NuevaSolicitud />} />
        <Route path="solicitudes/:id" element={<DetalleSolicitud />} />
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
