import type { Pool } from 'pg';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import { esUuid } from '../../shared/http/ids';
import { montosDeEmpleado } from './consultas';
import type { MontosDeEmpleado, ServicioSolicitudes } from './contrato';
import { aMonto } from './montos';
import { aSolicitud, COLUMNAS_SOLICITUD, type FilaSolicitud } from './filas';

/**
 * Implementación real del contrato de CU-01 sobre PostgreSQL.
 * La usa CU-03 para calcular el saldo disponible y CU-04 para armar sus avisos.
 */
export class ServicioSolicitudesPg implements ServicioSolicitudes {
  constructor(private readonly db: Pool) {}

  async montosPorEmpleado(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<MontosDeEmpleado> {
    if (![empresaId, empleadoId, tipoId].every(esUuid)) {
      return { pagado: '0.00', comprometido: '0.00' };
    }
    const m = await montosDeEmpleado(this.db, empresaId, empleadoId, tipoId);
    return { pagado: aMonto(m.pagado), comprometido: aMonto(m.comprometido) };
  }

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
