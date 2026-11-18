// Capa HTTP compartida: validación de identificadores UUID que llegan en la URL.
import type { Request } from 'express';
import { noEncontrado } from './errores';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** true si el valor es un UUID con formato válido. */
export const esUuid = (valor: unknown): valor is string =>
  typeof valor === 'string' && UUID.test(valor);

/** Id de la URL. Un id mal formado se trata como inexistente (404), no como error del servidor. */
export function idDeRuta(req: Request, nombre = 'id'): string {
  const id = req.params[nombre];
  if (!esUuid(id)) throw noEncontrado();
  return id;
}
