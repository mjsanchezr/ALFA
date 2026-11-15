import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSesion } from '../../modules/empresas/useSesion';

/** Sin sesión, cualquier pantalla de la aplicación lleva al inicio de sesión (y vuelve después). */
export function RutaProtegida({ children }: { children: ReactNode }) {
  const usuario = useSesion();
  const ubicacion = useLocation();
  if (!usuario) {
    return <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />;
  }
  return children;
}
