/**
 * Capa de servicios: implementa el contrato público de CU-01 con consultas SQL de solo lectura.
 * Todas las consultas filtran por empresa. Se entrega a los otros módulos mediante `Dependencias`.
 *
 * Diagramas: componentes (33), solicitudes/servicios (src > modules > solicitudes); clases (21),
 *   caja «control» ServicioSolicitudesPg.
 */

import type { Pool } from 'pg';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import { esUuid } from '../../../shared/http/ids';
import { montosDeEmpleado } from '../datos/consultas';
import type { MontosDeEmpleado, ServicioSolicitudes } from '../contrato';
import { aMonto } from '../dominio/montos';
import { aSolicitud, COLUMNAS_SOLICITUD, type FilaSolicitud } from '../datos/filas';

/**
 * Implementación real del contrato de CU-01 sobre PostgreSQL.
 * La usa CU-03 para calcular el saldo disponible y CU-04 para armar sus avisos.
 *
 * Diagramas: clases (21), caja «control» ServicioSolicitudesPg, fila «Implementaciones de los
 *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
 *   modules > solicitudes).
 */
export class ServicioSolicitudesPg implements ServicioSolicitudes {
  /**
   * Recibe el pool de conexiones a PostgreSQL con el que hace sus consultas.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
   * Diagramas: clases (21), caja «control» ServicioSolicitudesPg, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
   *   modules > solicitudes).
   */
  constructor(private readonly db: Pool) {}

  /**
   * Lo pagado y lo comprometido del empleado en ese tipo; con ids mal formados devuelve ceros.
   *
   * Secuencia: [EMP-05.21] recorrido «Ver el saldo disponible del empleado» (GET
   *   /api/empleados/:id/saldos), paso 21 de 23.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-05.20 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:220 (enTurno)
   *   Después: EMP-05.22 backend/src/shared/fechas/zona-caracas.ts:22 (hoyEnCaracas)
   *   También es [EMP-06.16] «Guardar los cambios del empleado».
   * Diagramas: clases (21), caja «control» ServicioSolicitudesPg, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
   *   modules > solicitudes).
   */
  async montosPorEmpleado(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<MontosDeEmpleado> {
    // Ids que no son UUID no pueden existir; se evita enviar a PostgreSQL un valor que haría fallar la consulta.
    if (![empresaId, empleadoId, tipoId].every(esUuid)) {
      return { pagado: '0.00', comprometido: '0.00' };
    }
    const m = await montosDeEmpleado(this.db, empresaId, empleadoId, tipoId);
    return { pagado: aMonto(m.pagado), comprometido: aMonto(m.comprometido) };
  }

  /**
   * Una solicitud de la empresa o null; filtra por empresa para no filtrar datos de otra.
   *
   * Secuencia: [SOL-05.61] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   61 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
   *     mensaje 28; 05, mensaje 15.
   *   Antes:   SOL-05.60 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71 (conDegradacion)
   *   Después: SOL-05.62 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202 (resolverReceptores)
   *   También es [SOL-06.26] «Descartar o cancelar la solicitud»; [SOL-07.38] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.27] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioSolicitudesPg, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
   *   modules > solicitudes).
   */
  async obtenerSolicitud(
    empresaId: string,
    solicitudId: string,
  ): Promise<SolicitudDeAnticipo | null> {
    if (!esUuid(empresaId) || !esUuid(solicitudId)) return null;
    const { rows } = await this.db.query<FilaSolicitud>(
      `SELECT ${COLUMNAS_SOLICITUD} FROM solicitud_anticipo s WHERE s.id = $1 AND s.empresa_id = $2`,
      [solicitudId, empresaId],
    );
    return rows[0] ? aSolicitud(rows[0]) : null;
  }
}
