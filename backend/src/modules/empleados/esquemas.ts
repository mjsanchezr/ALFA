import { z } from 'zod';

/**
 * Esquemas de entrada de CU-03 (zod). Un `ZodError` lo convierte en `400 VALIDACION` el
 * manejador común, con el campo y un mensaje pensado para la persona que llena el formulario.
 */

/** Largo máximo de lo que se escribe en la búsqueda y en el filtro por área. */
const MAX_BUSQUEDA = 100;

/**
 * Un parámetro de la URL vacío (`?area=`) equivale a no filtrar: así el formulario no tiene
 * que quitar los campos en blanco antes de pedir el listado.
 */
const filtroDeTexto = (maximo: number, mensajeMaximo: string) =>
  z
    .string({ error: 'Debe ser un texto' })
    .trim()
    .max(maximo, mensajeMaximo)
    .transform((valor) => (valor === '' ? undefined : valor))
    .optional();

/** Filtros de `GET /empleados` (la paginación la lee `leerPaginacion`). */
export const esquemaFiltrosEmpleados = z.object({
  buscar: filtroDeTexto(
    MAX_BUSQUEDA,
    `La búsqueda no puede superar los ${MAX_BUSQUEDA} caracteres`,
  ),
  area: filtroDeTexto(MAX_BUSQUEDA, `El área no puede superar los ${MAX_BUSQUEDA} caracteres`),
  activo: z
    .enum(['true', 'false'], { error: 'El filtro "activo" debe ser true o false' })
    .transform((valor) => valor === 'true')
    .optional(),
});

/**
 * Escapa los comodines de LIKE (`%`, `_`) y el propio carácter de escape (`\`) para que lo que
 * escribe la persona se busque de forma literal: buscar "100%" no debe traer a todos.
 * Se usa siempre con `ESCAPE '\'` en la consulta.
 */
export const escaparComodines = (texto: string): string => texto.replace(/[\\%_]/g, '\\$&');
