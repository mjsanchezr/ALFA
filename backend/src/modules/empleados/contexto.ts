/**
 * Contexto compartido de CU-03 Empleados: agrupa las dependencias que reciben las rutas y los
 * servicios. Lo construye el arranque de la aplicación y se pasa a `crearRutasEmpleados`.
 */

import type { Pool } from 'pg';
import type { Dependencias } from '../../dependencias';

/** Lo que necesitan las rutas de CU-03 para funcionar. */
export interface ContextoEmpleados {
  db: Pool;
  deps: Dependencias;
}
