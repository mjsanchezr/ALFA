import { SALDOS } from '../../shared/mocks/datos-fijos';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import type { MontosDeEmpleado, ServicioSolicitudes } from './contrato';

/** Mock de CU-01 para que CU-03 y CU-04 avancen sin la implementación real. */
export class ServicioSolicitudesMock implements ServicioSolicitudes {
  readonly solicitudes: SolicitudDeAnticipo[] = [];

  async montosPorEmpleado(
    _empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<MontosDeEmpleado> {
    const saldo = SALDOS.find((s) => s.empleadoId === empleadoId && s.tipoId === tipoId);
    return {
      pagado: saldo?.montoAnticipado ?? '0.00',
      comprometido: saldo?.montoComprometido ?? '0.00',
    };
  }

  async obtenerSolicitud(empresaId: string, solicitudId: string) {
    return this.solicitudes.find((s) => s.id === solicitudId && s.empresaId === empresaId) ?? null;
  }
}
