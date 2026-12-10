// Capa HTTP compartida: lectura y armado de listados paginados (RNF-04).
// Diagramas: componentes (33), shared/http (src > shared); clases (21), cajas «utility» paginacion,
//   «type» Paginacion.
import { z } from 'zod';
import type { Paginado } from '@alfa/shared';

/** RNF-04: todos los listados son paginados. */
export const TAMANO_PAGINA_POR_DEFECTO = 20;
/**
 * Máximo de elementos que se pueden pedir por página en un listado: 100.
 */
export const TAMANO_PAGINA_MAXIMO = 100;

/** Parámetros `pagina` y `tamanoPagina` de la URL: se convierten a número y se limitan (máximo 100). */
export const esquemaPaginacion = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanoPagina: z.coerce
    .number()
    .int()
    .min(1)
    .max(TAMANO_PAGINA_MAXIMO)
    .default(TAMANO_PAGINA_POR_DEFECTO),
});

/**
 * Página solicitada y tamaño de página ya validados.
 *
 * Diagramas: clases (21), caja «type» Paginacion, fila «Alias de tipo», columna «Común a todos los
 *   módulos».
 */
export type Paginacion = z.infer<typeof esquemaPaginacion>;

/**
 * Valida los parámetros de paginación de la URL y calcula el `offset` para SQL.
 * @throws ZodError (400) si la página o el tamaño son inválidos.
 *
 * Secuencia: paso común de 7 recorridos. Por ejemplo, [SOL-11.07] «Listar las solicitudes» (GET
 *   /api/solicitudes), paso 7 de 18.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-11.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 *   Después: SOL-11.08 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:260 (listar)
 *   Es el paso [SOL-11.07] [NOT-02.07] [NOT-03.06] [NOT-05.06] [EMP-03.07] [EMR-02.07] [USU-01.11].
 *     Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» paginacion, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/http (src > shared).
 */
export function leerPaginacion(query: unknown): Paginacion & { offset: number } {
  const p = esquemaPaginacion.parse(query ?? {});
  return { ...p, offset: (p.pagina - 1) * p.tamanoPagina };
}

/**
 * Arma la respuesta paginada; `total` es la cantidad de filas de toda la consulta, no solo de la página.
 *
 * Secuencia: paso común de 7 recorridos. Por ejemplo, [SOL-11.18] «Listar las solicitudes» (GET
 *   /api/solicitudes), paso 18 de 18.
 *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-11.17 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Después: la respuesta vuelve a SOL-11.01 frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:112 (useSolicitudesEnCurso)
 *   Es el paso [SOL-11.18] [NOT-02.12] [NOT-03.08] [NOT-05.08] [EMP-03.12] [EMR-02.10] [USU-01.14].
 *     Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» paginacion, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/http (src > shared).
 */
export function paginar<T>(datos: T[], total: number, p: Paginacion): Paginado<T> {
  return { datos, pagina: p.pagina, tamanoPagina: p.tamanoPagina, total };
}
