// Hook para leer el usuario en sesión desde cualquier componente. Lo usan App, RutaProtegida, el Layout y las pantallas por rol.
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
import { useSyncExternalStore } from 'react';
import type { Usuario } from '@alfa/shared';
import { EVENTO_SESION, usuarioEnSesion } from './api';

/**
 * Suscripción a useSyncExternalStore: se avisa a React cada vez que cambia la sesión (EVENTO_SESION).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/useSesion.ts:55 (useSesion)
 */
function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO_SESION, aviso);
  return () => window.removeEventListener(EVENTO_SESION, aviso);
}

// useSyncExternalStore compara por referencia: se guarda la última lectura
// para no crear un objeto nuevo en cada render.
let ultimaCadena = '';
/**
 * Último usuario leído de la sesión; se guarda para devolver siempre el mismo objeto mientras la
 * sesión no cambie.
 */
let ultimoUsuario: Usuario | null = null;
/**
 * Lee el usuario guardado en sessionStorage y devuelve siempre la misma referencia mientras no cambie.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/useSesion.ts:55 (useSesion)
 *   Después: frontend/src/modules/empresas/api.ts:205 (usuarioEnSesion)
 */
function leer(): Usuario | null {
  const u = usuarioEnSesion();
  const cadena = JSON.stringify(u);
  if (cadena !== ultimaCadena) {
    ultimaCadena = cadena;
    ultimoUsuario = u;
  }
  return ultimoUsuario;
}

/**
 * Usuario autenticado; se actualiza al iniciar o cerrar sesión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/Consentimiento.tsx:21 (Consentimiento)
 *   Antes:   frontend/src/modules/empresas/paginas/Empresas.tsx:19 (Empresas)
 *   Antes:   frontend/src/App.tsx:29 (InicioSegunRol) y 10 más
 *   Después: frontend/src/modules/empresas/useSesion.ts:34 (leer)
 * Diagramas: árbol de React (18), figura como «usa: useSesion()» en Consentimiento,
 *   DashboardReportes, DetalleSolicitud, Empleados y 9 más.
 */
export function useSesion(): Usuario | null {
  // Sin tercer argumento: no hay renderizado en servidor, solo en el navegador.
  return useSyncExternalStore(suscribir, leer);
}
