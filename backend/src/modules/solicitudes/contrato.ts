import type { EstadoSolicitud, Monto, SolicitudDeAnticipo } from '@alfa/shared';

export interface MontosDeEmpleado {
  /** Suma de solicitudes PAGADA. */
  pagado: Monto;
  /** Suma de monto aprobable en EN_REVISION, APROBADA y PAGO_INSTRUIDO (RN-03). */
  comprometido: Monto;
}

/** Una fila del resumen: cuántas solicitudes y por cuánto dinero. */
export interface FilaResumen {
  cantidad: number;
  /** Suma del monto aprobable (o del solicitado, si aún no tiene aprobable), exacta al céntimo. */
  monto: Monto;
}

/**
 * Resumen de las solicitudes de una empresa para el dashboard de CU-04 (RF-REP-01).
 * `porTipo` trae el id del tipo: CU-04 obtiene su código y nombre con
 * `deps.empresas.obtenerTipoAnticipo` (los tipos son datos de CU-02).
 */
export interface ResumenSolicitudes {
  porEstado: (FilaResumen & { estado: EstadoSolicitud })[];
  porTipo: (FilaResumen & { tipoId: string })[];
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
  /** Cantidades y montos por estado y por tipo de anticipo, solo de esa empresa (RN-13). */
  resumenPorEstadoYTipo(empresaId: string): Promise<ResumenSolicitudes>;
}
