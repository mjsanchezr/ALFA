/**
 * Contexto compartido de CU-01 Solicitudes: agrupa las dependencias que reciben las rutas y el
 * servicio. Lo arma `crearRutasSolicitudes` desde el arranque de la aplicación (inyección de
 * dependencias manual, sin variables globales).
 *
 * Diagramas: componentes (33), Archivos propios de solicitudes/ (src > modules > solicitudes);
 *   clases (21), caja ContextoSolicitudes.
 */

import type { Pool } from 'pg';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import type { AlmacenSoportes } from './datos/almacen';
import type { Cifrador } from './dominio/cifrado';

/**
 * Lo que necesitan las rutas y el servicio de CU-01.
 *
 * Diagramas: clases (21), caja ContextoSolicitudes, fila «Servicios», columna «Solicitudes
 *   (CU-01)».
 */
export interface ContextoSolicitudes {
  db: Pool;
  env: Env;
  deps: Dependencias;
  almacen: AlmacenSoportes;
  cifrador: Cifrador;
}
