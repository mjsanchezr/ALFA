import type { Empleado, SaldoDisponible } from '@alfa/shared';

export interface CrearEmpleadoDTO {
  empresaId: string;
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegralCentimos: number;
  fechaIngreso: Date;
}

export interface ModificarEmpleadoDTO {
  nombre?: string;
  area?: string;
  cargo?: string;
  salarioIntegralCentimos?: number;
}

export interface FiltrosListadoEmpleados {
  empresaId: string;
  busqueda?: string; // Búsqueda por cédula o nombre
  area?: string;
  pagina?: number;
  limite?: number;
}

export interface ResultadoPaginado<T> {
  datos: T[];
  total: number;
  pagina: number;
  limite: number;
}

/**
 * Contrato de CU-03 Empleados hacia los demás módulos.
 */
export interface ServicioEmpleados {
  registrarEmpleado(dto: CrearEmpleadoDTO): Promise<Empleado>;
  modificarEmpleado(empresaId: string, empleadoId: string, dto: ModificarEmpleadoDTO): Promise<Empleado>;
  desactivarEmpleado(empresaId: string, empleadoId: string): Promise<Empleado>;
  listarEmpleados(filtros: FiltrosListadoEmpleados): Promise<ResultadoPaginado<Empleado>>;
  obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null>;
  obtenerSaldo(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible | null>;
  recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string): Promise<void>;
}