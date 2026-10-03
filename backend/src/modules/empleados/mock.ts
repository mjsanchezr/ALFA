import type { Empleado } from '@alfa/shared';
import { EMPLEADOS, SALDOS } from '../../shared/mocks/datos-fijos';
import type {
  CrearEmpleadoDTO,
  FiltrosListadoEmpleados,
  ModificarEmpleadoDTO,
  ResultadoPaginado,
  ServicioEmpleados,
} from './contrato';

type EmpleadoMutable = {
  -readonly [K in keyof Empleado]: any;
} & {
  salarioIntegralCentimos?: number;
  salarioMensualCentimos?: number;
  estado?: string;
};

export class ServicioEmpleadosMock implements ServicioEmpleados {
  private empleados: Empleado[] = [...EMPLEADOS];

  async registrarEmpleado(dto: CrearEmpleadoDTO): Promise<Empleado> {
    const existeEnEmpresa = this.empleados.some(
      (e) => e.empresaId === dto.empresaId && e.cedula === dto.cedula,
    );

    if (existeEnEmpresa) {
      throw new Error('CEDULA_DUPLICADA_EN_EMPRESA');
    }

    const fechaFinal =
      dto.fechaIngreso instanceof Date ? dto.fechaIngreso : new Date(dto.fechaIngreso);

    const nuevoEmpleado = {
      id: `emp-${Date.now()}`,
      empresaId: dto.empresaId,
      cedula: dto.cedula,
      nombre: dto.nombre,
      area: dto.area,
      cargo: dto.cargo,
      salarioMensualCentimos: dto.salarioIntegralCentimos,
      salarioIntegralCentimos: dto.salarioIntegralCentimos,
      fechaIngreso: fechaFinal,
      estado: 'ACTIVO',
    } as unknown as Empleado;

    this.empleados.push(nuevoEmpleado);
    return nuevoEmpleado;
  }

  async modificarEmpleado(
    empresaId: string,
    empleadoId: string,
    dto: ModificarEmpleadoDTO,
  ): Promise<Empleado> {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) {
      throw new Error('EMPLEADO_NO_ENCONTRADO');
    }

    const empMutable = empleado as EmpleadoMutable;

    if (dto.nombre !== undefined) empMutable.nombre = dto.nombre;
    if (dto.area !== undefined) empMutable.area = dto.area;
    if (dto.cargo !== undefined) empMutable.cargo = dto.cargo;
    if (dto.salarioIntegralCentimos !== undefined) {
      empMutable.salarioMensualCentimos = dto.salarioIntegralCentimos;
      empMutable.salarioIntegralCentimos = dto.salarioIntegralCentimos;
    }

    return empleado;
  }

  async desactivarEmpleado(empresaId: string, empleadoId: string): Promise<Empleado> {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) {
      throw new Error('EMPLEADO_NO_ENCONTRADO');
    }

    (empleado as EmpleadoMutable).estado = 'INACTIVO';
    return empleado;
  }

  async listarEmpleados(filtros: FiltrosListadoEmpleados): Promise<ResultadoPaginado<Empleado>> {
    let resultado = this.empleados.filter((e) => e.empresaId === filtros.empresaId);

    if (filtros.busqueda) {
      const busquedaLower = filtros.busqueda.toLowerCase();
      resultado = resultado.filter(
        (e) =>
          e.cedula.toLowerCase().includes(busquedaLower) ||
          e.nombre.toLowerCase().includes(busquedaLower),
      );
    }

    if (filtros.area) {
      resultado = resultado.filter((e) => e.area.toLowerCase() === filtros.area?.toLowerCase());
    }

    const pagina = filtros.pagina && filtros.pagina > 0 ? filtros.pagina : 1;
    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 10;
    const inicio = (pagina - 1) * limite;
    const datosPaginados = resultado.slice(inicio, inicio + limite);

    return {
      datos: datosPaginados,
      total: resultado.length,
      pagina,
      limite,
    };
  }

  async obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null> {
    const empleado = this.empleados.find((e) => e.id === empleadoId && e.empresaId === empresaId);
    return empleado || null;
  }

  async obtenerSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    const empleado = await this.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) return null;
    return SALDOS.find((s) => s.empleadoId === empleadoId && s.tipoId === tipoId) || null;
  }

  async recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string): Promise<void> {
    const saldo = await this.obtenerSaldo(empresaId, empleadoId, tipoId);
    if (!saldo) throw new Error(`Sin saldo para empleado ${empleadoId} y tipo ${tipoId}`);
  }
}