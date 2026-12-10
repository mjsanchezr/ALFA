/**
 * Contexto compartido de CU-03 Empleados: agrupa las dependencias que reciben las rutas y los
 * servicios. Lo construye el arranque de la aplicación y se pasa a `crearRutasEmpleados`.
 *
 * Diagramas: componentes (33), Archivos propios de empleados/ (src > modules > empleados); clases
 *   (21), caja ContextoEmpleados.
 */

import type { Pool } from 'pg';
import type { Dependencias } from '../../dependencias';

/**
 * Lo que necesitan las rutas de CU-03 para funcionar.
 *
 * Diagramas: clases (21), caja ContextoEmpleados, fila «Servicios», columna «Empleados (CU-03)».
 */
export interface ContextoEmpleados {
  db: Pool;
  deps: Dependencias;
}
