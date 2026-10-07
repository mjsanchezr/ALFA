import { useEffect, useState } from 'react';

/** Cada cuánto se vuelven a pedir los datos mientras la pestaña está a la vista. */
export const INTERVALO_ACTUALIZACION_MS = 5000;

/**
 * Actualización en tiempo real de las pantallas: devuelve un número que cambia cada
 * `intervalo` ms mientras la pestaña está visible, y al instante cuando el usuario vuelve a
 * ella. Las pantallas lo ponen en las dependencias del efecto que carga sus datos, así que lo
 * que hace otro usuario (aprobar, pagar, registrar un empleado) aparece solo, sin recargar.
 * Con la pestaña oculta no consulta la API.
 */
export function useLatido(intervalo = INTERVALO_ACTUALIZACION_MS): number {
  const [latido, setLatido] = useState(0);

  useEffect(() => {
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const latir = () => {
      if (visible()) setLatido((n) => n + 1);
    };
    const reloj = setInterval(latir, intervalo);
    const alVolver = () => {
      if (visible()) setLatido((n) => n + 1);
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, [intervalo]);

  return latido;
}
