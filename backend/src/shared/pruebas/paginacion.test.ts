// Pruebas de la paginación (RNF-04): valores por defecto, offset, tamaño máximo y forma de la respuesta.
// Qué prueba: backend/src/shared/http/paginacion.ts.
// Diagramas: componentes (33), shared/pruebas (src > shared).
import { leerPaginacion, paginar, TAMANO_PAGINA_MAXIMO } from '../http/paginacion';

describe('paginación (RNF-04)', () => {
  it('usa valores por defecto', () => {
    expect(leerPaginacion({})).toEqual({ pagina: 1, tamanoPagina: 20, offset: 0 });
    expect(leerPaginacion(undefined)).toEqual({ pagina: 1, tamanoPagina: 20, offset: 0 });
  });

  it('calcula el offset', () => {
    expect(leerPaginacion({ pagina: '3', tamanoPagina: '50' }).offset).toBe(100);
  });

  it(`no permite páginas de más de ${TAMANO_PAGINA_MAXIMO}`, () => {
    expect(() => leerPaginacion({ tamanoPagina: '1000' })).toThrow();
  });

  it('arma la respuesta paginada', () => {
    expect(paginar([1, 2], 10, { pagina: 2, tamanoPagina: 2 })).toEqual({
      datos: [1, 2],
      pagina: 2,
      tamanoPagina: 2,
      total: 10,
    });
  });
});
