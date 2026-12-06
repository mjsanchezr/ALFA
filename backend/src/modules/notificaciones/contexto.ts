/**
 * Dependencias que reciben las rutas del módulo CU-04 al montarse en la aplicación.
 * Capa de cableado: lo usa `index.ts` y el armado del servidor (`app`), no tiene lógica.
 */
import type { Pool } from 'pg';
import type { Dependencias } from '../../dependencias';
import type { EnviadorDeCorreo } from './servicios/servicio-comunicados';

/** Lo que necesitan las rutas de la bandeja de avisos de CU-04. */
export interface ContextoNotificaciones {
  db: Pool;
  deps: Dependencias;
}

/** Lo que necesitan las rutas de las notificaciones de RRHH. */
export interface ContextoComunicados extends ContextoNotificaciones {
  correo?: EnviadorDeCorreo;
}
