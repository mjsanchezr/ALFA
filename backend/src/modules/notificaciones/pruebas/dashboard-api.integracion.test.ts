/**
 * Suite de integración de `GET /reportes/dashboard` por HTTP contra PostgreSQL real:
 * agrupación por estado y tipo, aislamiento entre empresas (RN-13) y control de rol.
 */
import {
  appCu01,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
  type EmpresaPrueba,
} from '../../../../tests/ayudantes-solicitudes';
import { crearBdTemporal, describirConBd, type BdTemporal } from '../../../../tests/ayudantes-bd';

describirConBd('CU-04 dashboard de solicitudes (RF-REP-01, integración)', () => {
  let bd: BdTemporal;

  beforeAll(async () => {
    bd = await crearBdTemporal();
  });
  afterAll(async () => {
    await bd.cerrar();
  });

  /** Empresa con dos solicitudes: una EN_REVISION y otra aprobada (PAGO_INSTRUIDO). */
  async function montar() {
    const ctx = appCu01(bd.pool);
    const empresa: EmpresaPrueba = await prepararEmpresa(bd.pool, 'GRANDE');
    const emp1 = await nuevoEmpleado(bd.pool, empresa.id);
    const emp2 = await nuevoEmpleado(bd.pool, empresa.id);

    const s1 = await solicitudEnviada(ctx.como(emp1), empresa.tipoId, '500.00', 'SALUD');
    const s2 = await solicitudEnviada(ctx.como(emp2), empresa.tipoId, '500.00', 'SALUD');
    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);

    const aprobacion = await ctx.como(empresa.rrhh).patch(`/solicitudes/${s2.body.id}/decision`, {
      decision: 'APROBAR',
      canalPago: 'CONTABILIDAD',
    });
    expect(aprobacion.status).toBe(200);

    return { ctx, empresa, emp1 };
  }

  it('agrupa conteos y montos por estado y por tipo, solo de la empresa (RN-13)', async () => {
    const { ctx, empresa } = await montar();

    const dash = await ctx.como(empresa.rrhh).get('/reportes/dashboard');
    expect(dash.status).toBe(200);

    const porEstado = Object.fromEntries(
      (dash.body.porEstado as { estado: string; cantidad: number; monto: string }[]).map((e) => [
        e.estado,
        e,
      ]),
    );
    expect(porEstado.EN_REVISION).toMatchObject({ cantidad: 1, monto: '500.00' });
    expect(porEstado.PAGO_INSTRUIDO).toMatchObject({ cantidad: 1, monto: '500.00' });

    expect(dash.body.porTipo).toEqual([{ codigo: 'PRESTACIONES', cantidad: 2, monto: '1000.00' }]);

    // Finanzas también puede verlo.
    const dashFinanzas = await ctx.como(empresa.finanzas).get('/reportes/dashboard');
    expect(dashFinanzas.status).toBe(200);

    // Una empresa distinta no ve esos datos (aislamiento por empresa, RN-13).
    const otra = await prepararEmpresa(bd.pool, 'PYME');
    const dashOtra = await ctx.como(otra.rrhh).get('/reportes/dashboard');
    expect(dashOtra.status).toBe(200);
    expect(dashOtra.body.porEstado).toEqual([]);
    expect(dashOtra.body.porTipo).toEqual([]);
  });

  it('el rol EMPLEADO no puede ver el dashboard (403)', async () => {
    const { ctx, emp1 } = await montar();
    const dash = await ctx.como(emp1).get('/reportes/dashboard');
    expect(dash.status).toBe(403);
  });
});
