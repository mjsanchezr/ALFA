// Guardia de rutas: envuelve el Layout principal en App.tsx para que solo entre quien tiene sesión.
// Diagramas: árbol de React (18), nodo RutaProtegida.
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSesion } from '../../modules/empresas/useSesion';

/**
 * Sin sesión, cualquier pantalla de la aplicación lleva al inicio de sesión (y vuelve después).
 *
 * Diagramas: árbol de React (18), App > RutaProtegida («guardia»).
 */
export function RutaProtegida({ children }: { children: ReactNode }) {
  const usuario = useSesion();
  const ubicacion = useLocation();
  // state.desde guarda la dirección pedida para que Ingresar pueda devolver al usuario ahí tras iniciar sesión.
  // replace evita que el botón Atrás vuelva a la pantalla protegida.
  if (!usuario) {
    return <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />;
  }
  return children;
}
