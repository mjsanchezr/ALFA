// Capa HTTP compartida: validación de identificadores UUID que llegan en la URL.
// Diagramas: componentes (33), shared/http (src > shared); clases (21), caja «utility» ids.
import type { Request } from 'express';
import { noEncontrado } from './errores';

/**
 * Expresión regular que reconoce un identificador UUID bien formado, sin distinguir mayúsculas de
 * minúsculas.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * true si el valor es un UUID con formato válido.
 *
 * Secuencia: paso común de 33 recorridos. Por ejemplo, [SOL-01.18] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 18 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.17 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75 (obtenerEmpleado)
 *   Después: SOL-01.19 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Es el paso [SOL-01.18] [SOL-02.08] [SOL-03.09] [SOL-04.08] [SOL-05.08] [SOL-06.08] [SOL-07.08]
 *     [SOL-08.07] [SOL-09.08] [SOL-10.08] [SOL-11.16] [SOL-12.08] [SOL-13.15] [SOL-14.14]
 *     [NOT-04.07] [NOT-06.07] [NOT-07.08] [NOT-08.08] [EMP-04.08] [EMP-05.08] [EMP-06.08]
 *     [EMP-07.08] [EMR-03.09] [EMR-04.08] [EMR-05.06] [EMR-06.08] [EMR-07.09] [EMR-09.08]
 *     [USU-01.09] [USU-02.09] [USU-03.09] [USU-04.06] [ACC-02.10]. Para seguir otro recorrido,
 *     busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» ids, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos»; componentes (33), shared/http (src > shared).
 */
export const esUuid = (valor: unknown): valor is string =>
  typeof valor === 'string' && UUID.test(valor);

/**
 * Id de la URL. Un id mal formado se trata como inexistente (404), no como error del servidor.
 *
 * Secuencia: paso común de 27 recorridos. Por ejemplo, [SOL-02.07] «Cambiar el monto del borrador»
 *   (PATCH /api/solicitudes/:id), paso 7 de 25.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-02.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 *   Después: SOL-02.08 backend/src/shared/http/ids.ts:29 (esUuid)
 *   Es el paso [SOL-02.07] [SOL-03.08] [SOL-04.07] [SOL-05.07] [SOL-06.07] [SOL-07.07] [SOL-08.06]
 *     [SOL-09.07] [SOL-10.07] [SOL-12.07] [NOT-04.06] [NOT-06.06] [NOT-07.07] [NOT-08.07]
 *     [EMP-04.07] [EMP-06.07] [EMP-07.07] [EMR-03.08] [EMR-04.07] [EMR-05.05] [EMR-06.07]
 *     [EMR-07.08] [EMR-09.07] [USU-01.08] [USU-02.08] [USU-03.08] [USU-04.05]. Para seguir otro
 *     recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» ids, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos»; componentes (33), shared/http (src > shared).
 */
export function idDeRuta(req: Request, nombre = 'id'): string {
  const id = req.params[nombre];
  if (!esUuid(id)) throw noEncontrado();
  return id;
}
