// Hook de actualización periódica ("polling") para que las listas se refresquen solas. Lo usan las pantallas con datos en vivo.
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
import { useEffect, useState } from 'react';

/** Cada cuánto se vuelven a pedir los datos mientras la pestaña está a la vista. */
export const INTERVALO_ACTUALIZACION_MS = 5000;

/**
 * Actualización en tiempo real de las pantallas: devuelve un número que cambia cada
 * `intervalo` ms mientras la pestaña está visible, y al instante cuando el usuario vuelve a
 * ella. Las pantallas lo ponen en las dependencias del efecto que carga sus datos, así que lo
 * que hace otro usuario (aprobar, pagar, registrar un empleado) aparece solo, sin recargar.
 * Con la pestaña oculta no consulta la API.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 *   Antes:   frontend/src/modules/empleados/paginas/MiInformacion.tsx:47 (MiInformacion)
 *   Antes:   frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51 (SaldoEmpleado) y 8 más
 *   Después: frontend/src/shared/hooks/useLatido.ts:42 (latir)
 *   Después: frontend/src/shared/hooks/useLatido.ts:50 (alVolver)
 * Diagramas: árbol de React (18), figura como «usa: useLatido()» en AdministrarEmpresas,
 *   ComunicadosRecibidos, DashboardReportes, DetalleSolicitud y 7 más.
 */
export function useLatido(intervalo = INTERVALO_ACTUALIZACION_MS): number {
  const [latido, setLatido] = useState(0);

  useEffect(() => {
    // typeof document cubre entornos sin DOM (pruebas de servidor).
    // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
    //   Antes:   frontend/src/shared/hooks/useLatido.ts:42 (latir)
    //   Antes:   frontend/src/shared/hooks/useLatido.ts:50 (alVolver)
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    /**
     * Avanza el contador del latido para que las pantallas vuelvan a pedir sus datos, solo si la
     * pestaña está a la vista.
     *
     * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
     *   Antes:   frontend/src/shared/hooks/useLatido.ts:25 (useLatido)
     *   Después: frontend/src/shared/hooks/useLatido.ts:33 (visible)
     */
    const latir = () => {
      if (visible()) setLatido((n) => n + 1);
    };
    const reloj = setInterval(latir, intervalo);
    // Al volver a la pestaña se actualiza de inmediato, sin esperar al próximo intervalo.
    // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
    //   Antes:   frontend/src/shared/hooks/useLatido.ts:25 (useLatido)
    //   Después: frontend/src/shared/hooks/useLatido.ts:33 (visible)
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
