/**
 * Pruebas de «Consultar solicitudes» contra PostgreSQL: totales por estado y por tipo con filtros,
 * tiempos de respuesta, exportación a CSV, constancia en PDF y aislamiento por empresa.
 *
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */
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
    expect(futuro.body).toMatchObject({ porEstado: [], porTipo: [] });
    expect(futuro.body.tiempos).toMatchObject({
      decididas: 0,
      pendientes: 0,
      respuestaHoras: null,
    });
  });

  it('cada empresa ve solo lo suyo (RN-13) y el empleado no consulta totales', async () => {
    const { ctx, emp1 } = await montar();
    const otra = await prepararEmpresa(bd.pool, 'PYME');
    const deOtra = await ctx.como(otra.finanzas).get('/solicitudes/totales');
    expect(deOtra.body).toMatchObject({ porEstado: [], porTipo: [] });
    expect((await ctx.como(emp1).get('/solicitudes/totales')).status).toBe(403);
  });

  it('mide los tiempos del recorrido: respuesta de RRHH, pago y pendientes (Sprint 2)', async () => {
    const { ctx, empresa, emp2 } = await montar();
    const t = (await ctx.como(empresa.rrhh).get('/solicitudes/totales')).body.tiempos;
    // Una decidida (aprobada) y una en revisión; nada pagado todavía.
    expect(t).toMatchObject({
      decididas: 1,
      decididasEn48h: 1,
      pendientes: 1,
      pendientesMasDe48h: 0,
    });
    expect(t.respuestaHoras).toBeGreaterThanOrEqual(0);
    expect(t.pagoHoras).toBeNull();
    expect(t.totalHoras).toBeNull();

    const aprobada = (await ctx.como(emp2).get('/solicitudes?estado=PAGO_INSTRUIDO')).body.datos[0];
    expect(aprobada.fechaEnvio).not.toBeNull();
    expect(aprobada.fechaDecision).not.toBeNull();
    expect(aprobada.fechaPago).toBeNull();
    await ctx
      .como(empresa.tesoreria)
      .post(`/solicitudes/${aprobada.id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'REF-TIEMPOS-1',
      })
      .expect(200);
    const despues = (await ctx.como(empresa.finanzas).get('/solicitudes/totales')).body.tiempos;
    expect(despues.pagoHoras).toBeGreaterThanOrEqual(0);
    expect(despues.totalHoras).toBeGreaterThanOrEqual(0);
    const pagada = (await ctx.como(emp2).get(`/solicitudes/${aprobada.id}`)).body;
    expect(pagada.fechaPago).not.toBeNull();
  });

  it('exporta la lista filtrada como CSV para Excel y lo audita (Sprint 2)', async () => {
    const { ctx, empresa, emp1 } = await montar();
    const res = await ctx.como(empresa.finanzas).get('/solicitudes/exportar?estado=EN_REVISION');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/solicitudes-\d{4}-\d{2}-\d{2}\.csv/);
    expect(res.headers['x-filas']).toBe('1');
    const texto: string = res.text;
    expect(texto.startsWith('\uFEFF')).toBe(true);
    const [cabecera, fila] = texto.replace('\uFEFF', '').trim().split('\r\n');
    expect(cabecera.split(';')).toEqual([
      'Fecha de creación',
      'Empleado',
      'Cédula',
      'Área',
      'Tipo de anticipo',
      'Causal',
      'Monto solicitado',
      'Monto aprobable',
      'Estado',
      'Fecha de envío',
      'Fecha de decisión',
      'Fecha de pago',
      'Canal de pago',
      'Referencia de pago',
      'Fecha del pago (Tesorería)',
      'Motivo de rechazo o incidencia',
      'Id',
    ]);
    const celdas = fila.split(';');
    expect(celdas[4]).toBe('Anticipo de prestaciones sociales');
    expect(celdas[5]).toBe('Atención médica y hospitalaria');
    expect(celdas[6]).toBe('300,00');
    expect(celdas[8]).toBe('En revisión');
    expect(celdas[9]).not.toBe('');

    const audit = await bd.pool.query(
      `SELECT detalle FROM registro_auditoria WHERE accion = 'EXPORTACION_SOLICITUDES' AND usuario_id = $1`,
      [empresa.finanzas.id],
    );
    expect(audit.rows[0].detalle).toEqual({ filtros: { estado: 'EN_REVISION' }, filas: 1 });

    // El empleado no exporta.
    expect((await ctx.como(emp1).get('/solicitudes/exportar')).status).toBe(403);
  });

  it('emite la constancia en PDF solo cuando el anticipo está pagado (Sprint 2)', async () => {
    const { ctx, empresa, emp1, emp2 } = await montar();
    const aprobada = (await ctx.como(emp2).get('/solicitudes?estado=PAGO_INSTRUIDO')).body.datos[0];
    const antes = await ctx.como(emp2).get(`/solicitudes/${aprobada.id}/constancia`);
    expect(antes.status).toBe(409);
    expect(antes.body.codigo).toBe('CONSTANCIA_NO_DISPONIBLE');

    await ctx
      .como(empresa.tesoreria)
      .post(`/solicitudes/${aprobada.id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'REF-CONSTANCIA',
      })
      .expect(200);

    for (const quien of [emp2, empresa.rrhh, empresa.tesoreria, empresa.finanzas]) {
      const pdf = await ctx.como(quien).get(`/solicitudes/${aprobada.id}/constancia`).buffer(true);
      expect(pdf.status).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.headers['content-disposition']).toMatch(/constancia-anticipo-[0-9a-f]{8}\.pdf/);
      expect(Buffer.from(pdf.body).subarray(0, 5).toString()).toBe('%PDF-');
    }
    // Otro empleado de la empresa no la ve (404: no se revela que exista); la otra empresa tampoco.
    expect((await ctx.como(emp1).get(`/solicitudes/${aprobada.id}/constancia`)).status).toBe(404);
    const otra = await prepararEmpresa(bd.pool, 'PYME');
    expect((await ctx.como(otra.rrhh).get(`/solicitudes/${aprobada.id}/constancia`)).status).toBe(
      404,
    );

    const audit = await bd.pool.query(
      `SELECT count(*)::int AS n FROM registro_auditoria WHERE accion = 'DESCARGA_CONSTANCIA' AND entidad_id = $1`,
      [aprobada.id],
    );
    expect(audit.rows[0].n).toBe(4);
  });

  it('un filtro inválido responde 400', async () => {
    const { ctx, empresa } = await montar();
    expect((await ctx.como(empresa.rrhh).get('/solicitudes/totales?estado=NADA')).status).toBe(400);
  });
});
