import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { MODULOS } from './modulos';
import { Inicio } from './pages/Inicio';
import { Ingresar } from './pages/empresas/Ingresar';
import { RecuperarClave } from './pages/empresas/RecuperarClave';
import { RestablecerClave } from './pages/empresas/RestablecerClave';
import { ModuloPendiente } from './pages/ModuloPendiente';
import { NoEncontrado } from './pages/NoEncontrado';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="ingresar" element={<Ingresar />} />
        <Route path="recuperar-clave" element={<RecuperarClave />} />
        <Route path="restablecer-clave" element={<RestablecerClave />} />
        {MODULOS.map((m) => (
          <Route key={m.codigo} path={m.ruta} element={<ModuloPendiente modulo={m} />} />
        ))}
        <Route path="*" element={<NoEncontrado />} />
      </Route>
    </Routes>
  );
}
