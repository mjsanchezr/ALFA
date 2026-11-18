// Hook de actualización periódica ("polling") para que las listas se refresquen solas. Lo usan las pantallas con datos en vivo.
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
    // typeof document cubre entornos sin DOM (pruebas de servidor).
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const latir = () => {
      if (visible()) setLatido((n) => n + 1);
    };
    const reloj = setInterval(latir, intervalo);
    // Al volver a la pestaña se actualiza de inmediato, sin esperar al próximo intervalo.
    const alVolver = () => {
      if (visible()) setLatido((n) => n + 1);
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    // Limpieza: se detienen el reloj y los oyentes al desmontar la pantalla o cambiar el intervalo.
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, [intervalo]);

  return latido;
}
