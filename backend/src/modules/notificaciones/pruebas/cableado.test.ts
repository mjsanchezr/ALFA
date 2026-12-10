/**
 * Suite de cableado de CU-04: comprueba que la aplicación registra el servicio real de
 * notificaciones (no el mock) y que la bandeja exige sesión.
 *
 * Qué prueba: backend/src/dependencias.ts, backend/src/modules/notificaciones/index.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import request from 'supertest';
import { crearDependencias } from '../../../dependencias';
import { ServicioNotificacionesPg } from '..';
import { appDePrueba, tokenPara } from '../../../../tests/ayudantes';

describe('CU-04 cableado en la aplicación', () => {
  it('dependencias.ts registra el servicio real, no el mock', () => {
    expect(crearDependencias().notificaciones).toBeInstanceOf(ServicioNotificacionesPg);
  });

  it('la API ya no responde 501 en la bandeja: usa el servicio real', async () => {
    // El administrador de la plataforma no tiene bandeja: responde sin consultar la base.
    const r = await request(appDePrueba())
      .get('/api/notificaciones')
      .set('Authorization', `Bearer ${tokenPara('ADMIN_PLATAFORMA')}`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ datos: [], pagina: 1, tamanoPagina: 20, total: 0, noLeidas: 0 });
  });

  it('la bandeja exige sesión', async () => {
    expect((await request(appDePrueba()).get('/api/notificaciones')).status).toBe(401);
  });
});
