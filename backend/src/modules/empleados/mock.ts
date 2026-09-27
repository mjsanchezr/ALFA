import { EMPLEADOS, SALDOS } from '../../shared/mocks/datos-fijos';
import type { ServicioEmpleados } from './contrato';

/** Mock de CU-03 con los saldos de los casos de prueba de la sección 15.1. */
export class ServicioEmpleadosMock implements ServicioEmpleados {
  async obtenerEmpleado(empresaId: string, empleadoId: string) {
    return EMPLEADOS.find((e) => e.id === empleadoId && e.empresaId === empresaId) ?? null;
  }

  async obtenerSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) return null;
    return SALDOS.find((s) => s.empleadoId === empleadoId && s.tipoId === tipoId) ?? null;
  }

  async recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const saldo = await this.obtenerSaldo(empresaId, empleadoId, tipoId);
    if (!saldo) throw new Error(`Sin saldo para empleado ${empleadoId} y tipo ${tipoId}`);
    return { ...saldo, fechaCalculo: new Date().toISOString() };
  }
}
