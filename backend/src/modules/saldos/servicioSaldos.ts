export interface GarantiaYSaldo {
  empleadoId: string;
  salarioMensualCentimos: number;
  antiguedadMeses: number;
  garantiaCentimos: number;
  topeCentimos: number;
  pagadoCentimos: number;
  comprometidoCentimos: number;
  saldoDisponibleCentimos: number;
}

export interface DependenciasSaldos {
  empleados: {
    obtenerPorId(
      id: string,
    ): Promise<{ id: string; salarioMensualCentimos: number; fechaIngreso: Date } | null>;
  };
  solicitudes: {
    montosPorEmpleado(
      empleadoId: string,
    ): Promise<{ pagadoCentimos: number; comprometidoCentimos: number }>;
  };
}

export class ServicioSaldos {
  constructor(private deps: DependenciasSaldos) {}

  private calcularGarantia(salarioMensualCentimos: number, antiguedadMeses: number): number {
    let porcentajeGarantia = 0;

    if (antiguedadMeses >= 12) {
      porcentajeGarantia = 1.0;
    } else if (antiguedadMeses >= 6) {
      porcentajeGarantia = 0.5;
    } else if (antiguedadMeses >= 3) {
      porcentajeGarantia = 0.25;
    } else {
      porcentajeGarantia = 0;
    }

    return Math.round(salarioMensualCentimos * porcentajeGarantia);
  }

  private calcularAntiguedadMeses(fechaIngreso: Date, fechaReferencia = new Date()): number {
    let meses = (fechaReferencia.getFullYear() - fechaIngreso.getFullYear()) * 12;
    meses -= fechaIngreso.getMonth();
    meses += fechaReferencia.getMonth();

    if (fechaReferencia.getDate() < fechaIngreso.getDate()) {
      meses--;
    }
    return Math.max(0, meses);
  }

  async obtenerSaldo(empleadoId: string): Promise<GarantiaYSaldo> {
    const empleado = await this.deps.empleados.obtenerPorId(empleadoId);
    if (!empleado) {
      throw new Error('EMPLEADO_NO_ENCONTRADO');
    }

    const antiguedadMeses = this.calcularAntiguedadMeses(empleado.fechaIngreso);
    const garantiaCentimos = this.calcularGarantia(
      empleado.salarioMensualCentimos,
      antiguedadMeses,
    );
    const topeCentimos = Math.round(garantiaCentimos * 0.75);

    const { pagadoCentimos, comprometidoCentimos } =
      await this.deps.solicitudes.montosPorEmpleado(empleadoId);
    const saldoDisponibleCentimos = Math.max(
      0,
      topeCentimos - pagadoCentimos - comprometidoCentimos,
    );

    return {
      empleadoId,
      salarioMensualCentimos: empleado.salarioMensualCentimos,
      antiguedadMeses,
      garantiaCentimos,
      topeCentimos,
      pagadoCentimos,
      comprometidoCentimos,
      saldoDisponibleCentimos,
    };
  }

  async recalcularSaldo(empleadoId: string): Promise<GarantiaYSaldo> {
    return this.obtenerSaldo(empleadoId);
  }
}
