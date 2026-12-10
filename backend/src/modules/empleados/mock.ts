/**
 * Implementación falsa del contrato de CU-03, con datos fijos, para desarrollar y probar otros
 * módulos sin base de datos. La usan las dependencias en modo mock.
 *
 * Diagramas: componentes (33), Archivos propios de empleados/ (src > modules > empleados); clases
 *   (21), caja «control» ServicioEmpleadosMock.
 */

import { EMPLEADOS, SALDOS } from '../../shared/mocks/datos-fijos';
import type { ServicioEmpleados } from './contrato';

/**
 * Mock de CU-03 con los saldos de los casos de prueba de la sección 15.1.
 *
 * Diagramas: clases (21), caja «control» ServicioEmpleadosMock, fila «Implementaciones de los
 *   contratos», columna «Empleados (CU-03)»; componentes (33), Archivos propios de empleados/ (src
 *   > modules > empleados).
 */
export class ServicioEmpleadosMock implements ServicioEmpleados {
  // Busca por id y empresa: respeta el aislamiento multiempresa igual que la versión real.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   backend/src/modules/empleados/mock.ts:37 (obtenerSaldo)
  // Diagramas: clases (21), caja «control» ServicioEmpleadosMock, fila «Implementaciones de los
  //   contratos», columna «Empleados (CU-03)»; componentes (33), Archivos propios de empleados/
  //   (src > modules > empleados).
  async obtenerEmpleado(empresaId: string, empleadoId: string) {
    return EMPLEADOS.find((e) => e.id === empleadoId && e.empresaId === empresaId) ?? null;
  }

  // Solo devuelve saldo si el empleado pertenece a la empresa indicada.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   backend/src/modules/empleados/mock.ts:49 (recalcularSaldo)
  //   Después: backend/src/modules/empleados/mock.ts:26 (obtenerEmpleado)
  // Diagramas: clases (21), caja «control» ServicioEmpleadosMock, fila «Implementaciones de los
  //   contratos», columna «Empleados (CU-03)»; componentes (33), Archivos propios de empleados/
  //   (src > modules > empleados).
  async obtenerSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) return null;
    return SALDOS.find((s) => s.empleadoId === empleadoId && s.tipoId === tipoId) ?? null;
  }

  // No recalcula nada real: devuelve el saldo fijo con la fecha de cálculo actualizada.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Después: backend/src/modules/empleados/mock.ts:37 (obtenerSaldo)
  // Diagramas: clases (21), caja «control» ServicioEmpleadosMock, fila «Implementaciones de los
  //   contratos», columna «Empleados (CU-03)»; componentes (33), Archivos propios de empleados/
  //   (src > modules > empleados).
  async recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const saldo = await this.obtenerSaldo(empresaId, empleadoId, tipoId);
    if (!saldo) throw new Error(`Sin saldo para empleado ${empleadoId} y tipo ${tipoId}`);
    return { ...saldo, fechaCalculo: new Date().toISOString() };
  }
}
