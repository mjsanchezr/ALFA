import { IDS, SALDOS } from '../../shared/mocks/datos-fijos';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import type { MontosDeEmpleado, ResumenSolicitudes, ServicioSolicitudes } from './contrato';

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

  /** Resumen fijo, coherente con los casos de la sección 15.1, para probar el dashboard de CU-04. */
  async resumenPorEstadoYTipo(): Promise<ResumenSolicitudes> {
    return {
      porEstado: [
        { estado: 'EN_REVISION', cantidad: 2, monto: '1200.00' },
        { estado: 'PAGO_INSTRUIDO', cantidad: 1, monto: '750.00' },
        { estado: 'PAGADA', cantidad: 3, monto: '1350.00' },
      ],
      porTipo: [{ tipoId: IDS.tipoPrestacionesGrande, cantidad: 6, monto: '3300.00' }],
    };
  }
}
