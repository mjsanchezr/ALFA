import type { Monto, SolicitudDeAnticipo } from '@alfa/shared';

export interface MontosDeEmpleado {
  /** Suma de solicitudes PAGADA. */
  pagado: Monto;
  /** Suma de monto aprobable en EN_REVISION, APROBADA y PAGO_INSTRUIDO (RN-03). */
  comprometido: Monto;
}

/**
 * Contrato de CU-01 Solicitudes hacia los demás módulos.
 * Responsable: Mario Sánchez.
 * Consumidores: CU-03 (montos para el saldo), CU-04 (datos para avisos y reportes).
 * Además, CU-01 publica los eventos de shared/eventos (ver BusDeEventos).
 */
export interface ServicioSolicitudes {
  montosPorEmpleado(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<MontosDeEmpleado>;
  obtenerSolicitud(empresaId: string, solicitudId: string): Promise<SolicitudDeAnticipo | null>;
}
