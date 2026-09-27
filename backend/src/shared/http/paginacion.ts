import { z } from 'zod';
import type { Paginado } from '@alfa/shared';

/** RNF-04: todos los listados son paginados. */
export const TAMANO_PAGINA_POR_DEFECTO = 20;
export const TAMANO_PAGINA_MAXIMO = 100;

export const esquemaPaginacion = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanoPagina: z.coerce
    .number()
    .int()
    .min(1)
    .max(TAMANO_PAGINA_MAXIMO)
    .default(TAMANO_PAGINA_POR_DEFECTO),
});

export type Paginacion = z.infer<typeof esquemaPaginacion>;

export function leerPaginacion(query: unknown): Paginacion & { offset: number } {
  const p = esquemaPaginacion.parse(query ?? {});
  return { ...p, offset: (p.pagina - 1) * p.tamanoPagina };
}

export function paginar<T>(datos: T[], total: number, p: Paginacion): Paginado<T> {
  return { datos, pagina: p.pagina, tamanoPagina: p.tamanoPagina, total };
}
