import type { Empleado, SaldoDisponible } from '@alfa/shared';

/**
 * Contrato de CU-03 Empleados hacia los demás módulos.
 * Responsable: Miguel Goncalves.
 * Consumidores: CU-01 Solicitudes (saldo disponible para fijar el monto aprobable).
 */
export interface ServicioEmpleados {
  obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null>;
  /** Saldo precalculado (sección 11.6). null si el empleado no tiene saldo para ese tipo. */
  obtenerSaldo(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible | null>;
  /**
   * Recalcula y guarda el saldo (UC-03.3). CU-01 lo invoca en cada cambio
   * de estado que afecte lo pagado o lo comprometido (RN-03).
   */
  recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string): Promise<SaldoDisponible>;
}
