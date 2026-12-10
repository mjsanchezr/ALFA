// Capa compartida de datos: ayudante para agrupar varias consultas en una transacción atómica.
// Diagramas: componentes (33), shared/db (src > shared) y Worker de correos (32); clases (21),
//   cajas «type» Consultor, «utility» transaccion.
import type { Pool, PoolClient } from 'pg';

/**
 * Cualquier objeto que ejecute consultas: el pool o un cliente dentro de una transacción.
 *
 * Diagramas: clases (21), caja «type» Consultor, fila «Alias de tipo», columna «Común a todos los
 *   módulos».
 */
export type Consultor = Pick<PoolClient, 'query'>;

/**
 * Ejecuta `fn` dentro de una transacción; si lanza, se revierte todo.
 *
 * Secuencia: paso común de 20 recorridos. Por ejemplo, [SOL-03.13] «Adjuntar un soporte» (POST
 *   /api/solicitudes/:id/soportes), paso 13 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.12 backend/src/modules/solicitudes/dominio/archivos.ts:38 (detectarMime)
 *   Después: SOL-03.14 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346 (cargar)
 *   Es el paso [SOL-03.13] [SOL-04.10] [SOL-05.29] [SOL-06.11] [SOL-07.20] [SOL-09.11] [NOT-01.09]
 *     [NOT-07.11] [NOT-08.11] [EMP-01.15] [EMP-06.20] [EMP-07.12] [EMR-01.10] [EMR-06.10]
 *     [EMR-07.14] [EMR-09.10] [USU-02.16] [USU-03.12] [USU-04.09] [ACC-05.08]. Para seguir otro
 *     recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» transaccion, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/db (src > shared) y Worker de correos (32).
 */
export async function enTransaccion<T>(db: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  // Se toma una conexión dedicada: BEGIN y COMMIT deben ocurrir en la misma conexión.
  const cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    // Si el ROLLBACK mismo falla se ignora, para no ocultar el error original.
    await cliente.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    // Siempre se devuelve la conexión al pool, haya salido bien o mal.
    cliente.release();
  }
}
