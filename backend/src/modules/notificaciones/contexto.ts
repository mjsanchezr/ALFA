import type { Pool } from 'pg';
import type { Dependencias } from '../../dependencias';

/** Lo que necesitan las rutas de la bandeja de avisos de CU-04. */
export interface ContextoNotificaciones {
  db: Pool;
  deps: Dependencias;
}
