/**
 * Implementación falsa del contrato de CU-03, con datos fijos, para desarrollar y probar otros
 * módulos sin base de datos. La usan las dependencias en modo mock.
 */

import { EMPLEADOS, SALDOS } from '../../shared/mocks/datos-fijos';
import type { ServicioEmpleados } from './contrato';

/** Mock de CU-03 con los saldos de los casos de prueba de la sección 15.1. */
export class ServicioEmpleadosMock implements ServicioEmpleados {
  // Busca por id y empresa: respeta el aislamiento multiempresa igual que la versión real.
  async obtenerEmpleado(empresaId: string, empleadoId: string) {
    return EMPLEADOS.find((e) => e.id === empleadoId && e.empresaId === empresaId) ?? null;
  }

  // Solo devuelve saldo si el empleado pertenece a la empresa indicada.
  async obtenerSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) return null;
    return SALDOS.find((s) => s.empleadoId === empleadoId && s.tipoId === tipoId) ?? null;
  }

  // No recalcula nada real: devuelve el saldo fijo con la fecha de cálculo actualizada.
  async recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const saldo = await this.obtenerSaldo(empresaId, empleadoId, tipoId);
    if (!saldo) throw new Error(`Sin saldo para empleado ${empleadoId} y tipo ${tipoId}`);
    return { ...saldo, fechaCalculo: new Date().toISOString() };
  }
}
