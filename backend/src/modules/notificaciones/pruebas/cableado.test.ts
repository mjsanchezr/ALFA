/**
 * Suite de cableado de CU-04: comprueba que la aplicación registra el servicio real de
 * notificaciones (no el mock), que la bandeja y el dashboard exigen sesión y rol, y que los
 * reportes de la iteración 2 siguen respondiendo 501.
 */
import request from 'supertest';
import { crearApp } from '../../../app';
import { crearDependencias } from '../../../dependencias';
import { ServicioEmpresasMock } from '../../empresas';
import { ServicioNotificacionesMock, ServicioNotificacionesPg } from '..';
import { ServicioSolicitudesMock } from '../../solicitudes';
import { appDePrueba, env, tokenPara } from '../../../../tests/ayudantes';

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

  it('el dashboard ya no es el 501 del esqueleto: app.ts entrega las dependencias a las rutas', async () => {
    // Con los mocks de CU-01 y CU-02 no hace falta base de datos: solo se comprueba el cableado.
    const deps = crearDependencias({
      empresas: new ServicioEmpresasMock(),
      solicitudes: new ServicioSolicitudesMock(),
      notificaciones: new ServicioNotificacionesMock(),
    });
    const r = await request(crearApp(env, deps))
      .get('/api/reportes/dashboard')
      .set('Authorization', `Bearer ${tokenPara('ADMIN_RRHH')}`);
    expect(r.status).toBe(200);
    // El tipo viene como id desde CU-01 y se traduce a su código con el contrato de CU-02.
    expect(r.body.porTipo).toEqual([{ codigo: 'PRESTACIONES', cantidad: 6, monto: '3300.00' }]);
    expect(r.body.porEstado.map((f: { estado: string }) => f.estado)).toEqual([
      'EN_REVISION',
      'PAGO_INSTRUIDO',
      'PAGADA',
    ]);
  });

  it('el dashboard exige sesión y el rol de RRHH o Finanzas', async () => {
    const app = appDePrueba();
    expect((await request(app).get('/api/reportes/dashboard')).status).toBe(401);
    for (const rol of ['EMPLEADO', 'TESORERIA', 'ADMIN_PLATAFORMA'] as const) {
      const r = await request(app)
        .get('/api/reportes/dashboard')
        .set('Authorization', `Bearer ${tokenPara(rol)}`);
      expect([rol, r.status, r.body.codigo]).toEqual([rol, 403, 'ACCESO_DENEGADO']);
    }
  });

  it('los reportes de anticipos siguen pendientes (iteración 2): responden 501', async () => {
    const r = await request(appDePrueba())
      .get('/api/reportes/anticipos?agrupar=total')
      .set('Authorization', `Bearer ${tokenPara('ADMIN_RRHH')}`);
    expect(r.status).toBe(501);
    expect(r.body.codigo).toBe('NO_IMPLEMENTADO');
  });
});
