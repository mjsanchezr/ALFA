import type { Pool } from 'pg';
import type { Dependencias } from '../../dependencias';

/** Lo que necesitan las rutas de CU-03 para funcionar. */
export interface ContextoEmpleados {
  db: Pool;
  deps: Dependencias;
}
