/**
 * Prueba de integración del almacén de soportes en PostgreSQL: guardar, leer, reemplazar y
 * eliminar contra una base de datos temporal real.
 *
 * Qué prueba: backend/src/modules/solicitudes/index.ts.
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */

import { AlmacenPostgres } from '..';
import { crearBdTemporal, describirConBd, type BdTemporal } from '../../../../tests/ayudantes-bd';

/** Soportes cifrados en PostgreSQL (migración 002): el almacén de Render gratis. */
describirConBd('AlmacenPostgres (ALMACEN_SOPORTES=postgres)', () => {
  let bd: BdTemporal;
  let almacen: AlmacenPostgres;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    almacen = new AlmacenPostgres(bd.pool);
  }, 60_000);
  afterAll(async () => {
    await bd?.cerrar();
  });

  it('guarda, lee byte a byte y elimina', async () => {
    const contenido = Buffer.from([0, 1, 2, 250, 251, 252, 255]);
    await almacen.guardar('empresa/solicitud/soporte', contenido);
    expect((await almacen.leer('empresa/solicitud/soporte')).equals(contenido)).toBe(true);

    await almacen.eliminar('empresa/solicitud/soporte');
    await expect(almacen.leer('empresa/solicitud/soporte')).rejects.toThrow(/No existe/);
  });

  it('guardar dos veces la misma clave reemplaza el contenido', async () => {
    await almacen.guardar('clave', Buffer.from('uno'));
    await almacen.guardar('clave', Buffer.from('dos'));
    expect((await almacen.leer('clave')).toString()).toBe('dos');
  });

  it('eliminar una clave inexistente no falla', async () => {
    await expect(almacen.eliminar('no-existe')).resolves.toBeUndefined();
  });
});
