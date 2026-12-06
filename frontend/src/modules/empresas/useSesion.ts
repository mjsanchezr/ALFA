// Hook para leer el usuario en sesión desde cualquier componente. Lo usan App, RutaProtegida, el Layout y las pantallas por rol.
import { useSyncExternalStore } from 'react';
import type { Usuario } from '@alfa/shared';
import { EVENTO_SESION, usuarioEnSesion } from './api';

/** Suscripción a useSyncExternalStore: se avisa a React cada vez que cambia la sesión (EVENTO_SESION). */
function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO_SESION, aviso);
  return () => window.removeEventListener(EVENTO_SESION, aviso);
}

// useSyncExternalStore compara por referencia: se guarda la última lectura
// para no crear un objeto nuevo en cada render.
let ultimaCadena = '';
let ultimoUsuario: Usuario | null = null;
/** Lee el usuario guardado en sessionStorage y devuelve siempre la misma referencia mientras no cambie. */
function leer(): Usuario | null {
  const u = usuarioEnSesion();
  const cadena = JSON.stringify(u);
  if (cadena !== ultimaCadena) {
    ultimaCadena = cadena;
    ultimoUsuario = u;
  }
  return ultimoUsuario;
}

/** Usuario autenticado; se actualiza al iniciar o cerrar sesión. */
export function useSesion(): Usuario | null {
  // Sin tercer argumento: no hay renderizado en servidor, solo en el navegador.
  return useSyncExternalStore(suscribir, leer);
}
