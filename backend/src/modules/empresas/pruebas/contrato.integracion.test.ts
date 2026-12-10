// Pruebas de integración de `ServicioEmpresasPg` como contrato hacia otros módulos: orden de los
// Qué prueba: backend/src/modules/empresas/index.ts.
// Diagramas: componentes (33), empresas/pruebas (src > modules > empresas).
// tipos de anticipo y aislamiento entre dos empresas (RN-13).
import { ServicioEmpresasPg } from '..';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

/** Contrato de CU-02 que consume CU-03: `listarTiposAnticipo` contra PostgreSQL real. */
describirConBd('CU-02 contrato: listarTiposAnticipo (PostgreSQL)', () => {
  let bd: BdTemporal;
  let servicio: ServicioEmpresasPg;
  let empresaA: string;
  let empresaB: string;

  // Inserta un tipo de anticipo; JORNADA_EXTENDIDA lleva tope en monto, como exige RN-11.
  const insertarTipo = (
    empresaId: string,
    codigo: 'PRESTACIONES' | 'JORNADA_EXTENDIDA' | 'VIATICOS',
    activo: boolean,
  ) =>
    bd.pool.query(
      `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre, tope_monto, activo)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        empresaId,
        codigo,
        `Tipo ${codigo}`,
        codigo === 'JORNADA_EXTENDIDA' ? '500.00' : null,
        activo,
      ],
    );

  beforeAll(async () => {
    bd = await crearBdTemporal();
    servicio = new ServicioEmpresasPg(bd.pool);
    // Dos empresas para comprobar que los datos de una no aparecen en la otra.
    empresaA = await insertarEmpresa(bd.pool);
    empresaB = await insertarEmpresa(bd.pool);
    // Se insertan fuera de orden a propósito: el resultado debe venir ordenado por código.
    await insertarTipo(empresaA, 'VIATICOS', false);
    await insertarTipo(empresaA, 'PRESTACIONES', true);
    await insertarTipo(empresaA, 'JORNADA_EXTENDIDA', false);
    await insertarTipo(empresaB, 'PRESTACIONES', true);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  it('devuelve los tipos activos e inactivos de la empresa, ordenados por código', async () => {
    const tipos = await servicio.listarTiposAnticipo(empresaA);
    expect(tipos.map((t) => [t.codigo, t.activo])).toEqual([
      ['PRESTACIONES', true],
      ['JORNADA_EXTENDIDA', false],
      ['VIATICOS', false],
    ]);
    expect(tipos.every((t) => t.empresaId === empresaA)).toBe(true);
  });

  it('entrega los montos como texto con dos decimales y el resto de campos del tipo', async () => {
    const jornada = (await servicio.listarTiposAnticipo(empresaA)).find(
      (t) => t.codigo === 'JORNADA_EXTENDIDA',
    );
    expect(jornada).toMatchObject({
      nombre: 'Tipo JORNADA_EXTENDIDA',
      topeMonto: '500.00',
      topePorcentaje: null,
      causalesPermitidas: [],
      soportesRequeridos: [],
    });
  });

  it('no mezcla los tipos de otra empresa (RN-13)', async () => {
    const tipos = await servicio.listarTiposAnticipo(empresaB);
    expect(tipos).toHaveLength(1);
    expect(tipos[0]).toMatchObject({ empresaId: empresaB, codigo: 'PRESTACIONES' });
  });

  it('una empresa sin tipos o un id que no es UUID devuelven una lista vacía', async () => {
    const sinTipos = await insertarEmpresa(bd.pool);
    expect(await servicio.listarTiposAnticipo(sinTipos)).toEqual([]);
    expect(await servicio.listarTiposAnticipo('no-es-un-uuid')).toEqual([]);
  });
});
