import type { Pool } from 'pg';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import type { EnviadorCorreo } from './servicios/correo';

/** Lo que necesitan las rutas y servicios de CU-02 para funcionar. */
export interface ContextoEmpresas {
  db: Pool;
  env: Env;
  deps: Dependencias;
  correo: EnviadorCorreo;
}
