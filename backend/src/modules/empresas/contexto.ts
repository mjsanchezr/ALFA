// Contexto compartido de CU-02: lo que `app.ts` entrega a las rutas y servicios de empresas, usuarios y autenticación.
// Diagramas: componentes (33), Archivos propios de empresas/ (src > modules > empresas); clases
//   (21), caja ContextoEmpresas.
import type { Pool } from 'pg';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import type { EnviadorCorreo } from './servicios/correo';

/**
 * Lo que necesitan las rutas y servicios de CU-02 para funcionar.
 *
 * Diagramas: clases (21), caja ContextoEmpresas, fila «Servicios», columna «Empresas y seguridad
 *   (CU-02)».
 */
export interface ContextoEmpresas {
  db: Pool;
  env: Env;
  deps: Dependencias;
  correo: EnviadorCorreo;
}
