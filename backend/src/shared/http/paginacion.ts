// Capa HTTP compartida: lectura y armado de listados paginados (RNF-04).
import { z } from 'zod';
import type { Paginado } from '@alfa/shared';

/** RNF-04: todos los listados son paginados. */
export const TAMANO_PAGINA_POR_DEFECTO = 20;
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

/** Página solicitada y tamaño de página ya validados. */
export type Paginacion = z.infer<typeof esquemaPaginacion>;

/**
 * Valida los parámetros de paginación de la URL y calcula el `offset` para SQL.
 * @throws ZodError (400) si la página o el tamaño son inválidos.
 */
export function leerPaginacion(query: unknown): Paginacion & { offset: number } {
  const p = esquemaPaginacion.parse(query ?? {});
  return { ...p, offset: (p.pagina - 1) * p.tamanoPagina };
}

/** Arma la respuesta paginada; `total` es la cantidad de filas de toda la consulta, no solo de la página. */
export function paginar<T>(datos: T[], total: number, p: Paginacion): Paginado<T> {
  return { datos, pagina: p.pagina, tamanoPagina: p.tamanoPagina, total };
}
