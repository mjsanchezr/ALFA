import { useSyncExternalStore } from 'react';
import type { Usuario } from '@alfa/shared';
import { EVENTO_SESION, usuarioEnSesion } from './api-autenticacion';

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO_SESION, aviso);
  return () => window.removeEventListener(EVENTO_SESION, aviso);
}

// useSyncExternalStore compara por referencia: se guarda la última lectura
// para no crear un objeto nuevo en cada render.
let ultimaCadena = '';
let ultimoUsuario: Usuario | null = null;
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
  return useSyncExternalStore(suscribir, leer);
}
