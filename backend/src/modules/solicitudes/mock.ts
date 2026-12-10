/**
 * Implementación falsa del contrato de CU-01, con datos fijos, para desarrollar y probar CU-03 y CU-04
 * sin base de datos. La usan las dependencias en modo mock.
 *
 * Diagramas: componentes (33), Archivos propios de solicitudes/ (src > modules > solicitudes);
 *   clases (21), caja «control» ServicioSolicitudesMock.
 */

import { SALDOS } from '../../shared/mocks/datos-fijos';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import type { MontosDeEmpleado, ServicioSolicitudes } from './contrato';

/**
 * Mock de CU-01 para que CU-03 y CU-04 avancen sin la implementación real.
 *
 * Diagramas: clases (21), caja «control» ServicioSolicitudesMock, fila «Implementaciones de los
 *   contratos», columna «Solicitudes (CU-01)»; componentes (33), Archivos propios de solicitudes/
 *   (src > modules > solicitudes).
 */
export class ServicioSolicitudesMock implements ServicioSolicitudes {
  readonly solicitudes: SolicitudDeAnticipo[] = [];

  /**
   * Toma los montos del saldo fijo del empleado; si no hay, devuelve cero.
   *
   * Diagramas: clases (21), caja «control» ServicioSolicitudesMock, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), Archivos propios de solicitudes/
   *   (src > modules > solicitudes).
   */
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

  /**
   * Busca en la lista en memoria respetando la empresa, igual que la versión real.
   *
   * Diagramas: clases (21), caja «control» ServicioSolicitudesMock, fila «Implementaciones de los
   *   contratos», columna «Solicitudes (CU-01)»; componentes (33), Archivos propios de solicitudes/
   *   (src > modules > solicitudes).
   */
  async obtenerSolicitud(empresaId: string, solicitudId: string) {
    return this.solicitudes.find((s) => s.id === solicitudId && s.empresaId === empresaId) ?? null;
  }
}
