/**
 * Contrato público de CU-01 Solicitudes: lo único que los demás módulos (CU-03 Empleados y
 * CU-04) pueden usar de este módulo. No pertenece a una capa: es la frontera entre módulos.
 *
 * Diagramas: componentes (33), Archivos propios de solicitudes/ (src > modules > solicitudes);
 *   clases (21), cajas MontosDeEmpleado, «interface» ServicioSolicitudes.
 */

import type { Monto, SolicitudDeAnticipo } from '@alfa/shared';

/**
 * Dinero ya movido y dinero reservado de un empleado en un tipo de anticipo (RN-03).
 *
 * Diagramas: clases (21), caja MontosDeEmpleado, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
export interface MontosDeEmpleado {
  /** Suma de solicitudes PAGADA. */
  pagado: Monto;
  /** Suma de monto aprobable en EN_REVISION, APROBADA y PAGO_INSTRUIDO (RN-03). */
  comprometido: Monto;
}

/**
 * Contrato de CU-01 Solicitudes hacia los demás módulos.
 * Responsable: Mario Sánchez.
 * Consumidores: CU-03 (montos para el saldo), CU-04 (datos para avisos).
 * Además, CU-01 publica los eventos de shared/eventos (ver BusDeEventos).
 *
 * Diagramas: clases (21), caja «interface» ServicioSolicitudes, fila «Contratos», columna
 *   «Solicitudes (CU-01)».
 */
export interface ServicioSolicitudes {
  /** Lo pagado y lo comprometido del empleado en ese tipo; CU-03 lo resta del tope para el saldo. */
  montosPorEmpleado(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<MontosDeEmpleado>;
  /** Una solicitud de la empresa, o null si no existe o es de otra empresa. */
  obtenerSolicitud(empresaId: string, solicitudId: string): Promise<SolicitudDeAnticipo | null>;
}
