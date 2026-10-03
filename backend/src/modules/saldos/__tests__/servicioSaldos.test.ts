import { describe, test, expect, beforeEach, jest } from '@jest/globals';
import { ServicioSaldos } from '../servicioSaldos';

describe('CU-03: ServicioSaldos - Pruebas Unitarias', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let depsMock: any;
  let servicio: ServicioSaldos;

  beforeEach(() => {
    depsMock = {
      empleados: { obtenerPorId: jest.fn() },
      solicitudes: { montosPorEmpleado: jest.fn() },
    };
    servicio = new ServicioSaldos(depsMock);
  });

  test('Error si el empleado no existe', async () => {
    depsMock.empleados.obtenerPorId.mockResolvedValue(null);
    await expect(servicio.obtenerSaldo('emp-000')).rejects.toThrow('EMPLEADO_NO_ENCONTRADO');
  });

  test('Garantia y tope cero para antigüedad < 3 meses', async () => {
    const fecha = new Date();
    fecha.setMonth(fecha.getMonth() - 1);

    depsMock.empleados.obtenerPorId.mockResolvedValue({
      id: 'emp-1',
      salarioMensualCentimos: 100000,
      fechaIngreso: fecha,
    });
    depsMock.solicitudes.montosPorEmpleado.mockResolvedValue({
      pagadoCentimos: 0,
      comprometidoCentimos: 0,
    });

    const res = await servicio.obtenerSaldo('emp-1');
    expect(res.garantiaCentimos).toBe(0);
    expect(res.saldoDisponibleCentimos).toBe(0);
  });

  test('Cálculo exacto con antigüedad >= 12 meses y solicitudes activas', async () => {
    const fecha = new Date();
    fecha.setFullYear(fecha.getFullYear() - 2);

    depsMock.empleados.obtenerPorId.mockResolvedValue({
      id: 'emp-2',
      salarioMensualCentimos: 200000, // $2,000.00
      fechaIngreso: fecha,
    });
    depsMock.solicitudes.montosPorEmpleado.mockResolvedValue({
      pagadoCentimos: 30000, // $300.00
      comprometidoCentimos: 20000, // $200.00
    });

    const res = await servicio.obtenerSaldo('emp-2');
    expect(res.garantiaCentimos).toBe(200000); // 100%
    expect(res.topeCentimos).toBe(150000); // 75%
    expect(res.saldoDisponibleCentimos).toBe(100000); // $1500 - $300 - $200 = $1000
  });
});
