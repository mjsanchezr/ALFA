import {
  appCu01,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
  type EmpresaPrueba,
} from '../../../../tests/ayudantes-solicitudes';
import { crearBdTemporal, describirConBd, type BdTemporal } from '../../../../tests/ayudantes-bd';

/**
 * Historia «Consultar solicitudes» (Brief v1.1, #64): totales por estado y por tipo con los
 * mismos filtros de la lista. Es lo que antes era el dashboard de reportes.
 */
describirConBd('Gestión de solicitudes: consultar solicitudes con totales', () => {
  let bd: BdTemporal;

  beforeAll(async () => {
    bd = await crearBdTemporal();
  }, 60_000);
  afterAll(async () => {
    await bd.cerrar();
  });

  /** Empresa con dos solicitudes de dos empleados: una en revisión y otra aprobada. */
  async function montar() {
    const ctx = appCu01(bd.pool);
    const empresa: EmpresaPrueba = await prepararEmpresa(bd.pool, 'GRANDE');
    const emp1 = await nuevoEmpleado(bd.pool, empresa.id);
    const emp2 = await nuevoEmpleado(bd.pool, empresa.id);
    const s1 = await solicitudEnviada(ctx.como(emp1), empresa.tipoId, '300.00', 'SALUD');
    const s2 = await solicitudEnviada(ctx.como(emp2), empresa.tipoId, '500.00', 'SALUD');
    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);
    await ctx
      .como(empresa.rrhh)
      .patch(`/solicitudes/${s2.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'CONTABILIDAD',
      })
      .expect(200);
    return { ctx, empresa, emp1, emp2 };
  }

  it('sin filtros: totales de la empresa por estado y por tipo', async () => {
    const { ctx, empresa } = await montar();
    const res = await ctx.como(empresa.finanzas).get('/solicitudes/totales');
    expect(res.status).toBe(200);
    expect(res.body.porEstado).toEqual([
      { estado: 'EN_REVISION', cantidad: 1, monto: '300.00' },
      { estado: 'PAGO_INSTRUIDO', cantidad: 1, monto: '500.00' },
    ]);
    expect(res.body.porTipo).toEqual([{ codigo: 'PRESTACIONES', cantidad: 2, monto: '800.00' }]);
  });

  it('con filtros de estado y de empleado, igual que la lista', async () => {
    const { ctx, empresa, emp1 } = await montar();
    const porEstado = await ctx
      .como(empresa.rrhh)
      .get('/solicitudes/totales?estado=PAGO_INSTRUIDO');
    expect(porEstado.body.porTipo).toEqual([
      { codigo: 'PRESTACIONES', cantidad: 1, monto: '500.00' },
    ]);

    const porEmpleado = await ctx
      .como(empresa.tesoreria)
      .get(`/solicitudes/totales?empleadoId=${emp1.empleadoId}`);
    expect(porEmpleado.body.porEstado).toEqual([
      { estado: 'EN_REVISION', cantidad: 1, monto: '300.00' },
    ]);

    const futuro = await ctx.como(empresa.rrhh).get('/solicitudes/totales?desde=2099-01-01');
    expect(futuro.body).toEqual({ porEstado: [], porTipo: [] });
  });

  it('cada empresa ve solo lo suyo (RN-13) y el empleado no consulta totales', async () => {
    const { ctx, emp1 } = await montar();
    const otra = await prepararEmpresa(bd.pool, 'PYME');
    const deOtra = await ctx.como(otra.finanzas).get('/solicitudes/totales');
    expect(deOtra.body).toEqual({ porEstado: [], porTipo: [] });
    expect((await ctx.como(emp1).get('/solicitudes/totales')).status).toBe(403);
  });

  it('un filtro inválido responde 400', async () => {
    const { ctx, empresa } = await montar();
    expect((await ctx.como(empresa.rrhh).get('/solicitudes/totales?estado=NADA')).status).toBe(400);
  });
});
