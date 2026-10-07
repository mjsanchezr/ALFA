import request from 'supertest';
import { crearDependencias } from '../../src/dependencias';
import { ServicioNotificacionesPg } from '../../src/modules/notificaciones';
import { appDePrueba, tokenPara } from '../ayudantes';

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

  it('el dashboard sigue pendiente (otro paquete): responde 501 con su pendiente', async () => {
    const r = await request(appDePrueba())
      .get('/api/reportes/dashboard')
      .set('Authorization', `Bearer ${tokenPara('ADMIN_RRHH')}`);
    expect(r.status).toBe(501);
    expect(r.body.codigo).toBe('NO_IMPLEMENTADO');
  });
});
