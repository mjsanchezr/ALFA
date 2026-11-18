/**
 * Capa de servicios: implementa el contrato público de CU-01 con consultas SQL de solo lectura.
 * Todas las consultas filtran por empresa. Se entrega a los otros módulos mediante `Dependencias`.
 */

import type { Pool } from 'pg';
import type { EstadoSolicitud, SolicitudDeAnticipo } from '@alfa/shared';
import { esUuid } from '../../../shared/http/ids';
import { montosDeEmpleado } from '../datos/consultas';
import type { MontosDeEmpleado, ResumenSolicitudes, ServicioSolicitudes } from '../contrato';
import { aMonto } from '../dominio/montos';
import { aSolicitud, COLUMNAS_SOLICITUD, type FilaSolicitud } from '../datos/filas';

/**
 * Implementación real del contrato de CU-01 sobre PostgreSQL.
 * La usa CU-03 para calcular el saldo disponible y CU-04 para armar sus avisos.
 */
export class ServicioSolicitudesPg implements ServicioSolicitudes {
  constructor(private readonly db: Pool) {}

  /** Lo pagado y lo comprometido del empleado en ese tipo; con ids mal formados devuelve ceros. */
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

  /** Una solicitud de la empresa o null; filtra por empresa para no filtrar datos de otra. */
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

  /** Cantidad y monto por estado y por tipo de anticipo de la empresa (dashboard de CU-04). */
  async resumenPorEstadoYTipo(empresaId: string): Promise<ResumenSolicitudes> {
    if (!esUuid(empresaId)) return { porEstado: [], porTipo: [] };
    // El monto se suma en PostgreSQL (NUMERIC) y se lee como texto: exacto al céntimo (RNF-08).
    const monto =
      'coalesce(sum(coalesce(monto_aprobable, monto_solicitado)), 0)::numeric(14,2)::text';
    const [estados, tipos] = await Promise.all([
      this.db.query<{ estado: EstadoSolicitud; cantidad: number; monto: string }>(
        `SELECT estado, count(*)::int AS cantidad, ${monto} AS monto
           FROM solicitud_anticipo WHERE empresa_id = $1
          GROUP BY estado ORDER BY estado`,
        [empresaId],
      ),
      this.db.query<{ tipoId: string; cantidad: number; monto: string }>(
        `SELECT tipo_id AS "tipoId", count(*)::int AS cantidad, ${monto} AS monto
           FROM solicitud_anticipo WHERE empresa_id = $1
          GROUP BY tipo_id ORDER BY tipo_id`,
        [empresaId],
      ),
    ]);
    return { porEstado: estados.rows, porTipo: tipos.rows };
  }
}
