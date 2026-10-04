import { Router } from 'express';
import type { ServicioNotificaciones } from './contrato';
import { ControladorNotificaciones } from './controlador';
import { ServicioNotificacionesMock } from './mock';

export function crearRutasNotificaciones(servicio?: ServicioNotificaciones): Router {
  const router = Router();
  const srv = servicio || new ServicioNotificacionesMock();
  const controlador = new ControladorNotificaciones(srv);

  router.get('/', controlador.obtenerNotificaciones);
  router.patch('/:id/leida', controlador.marcarComoLeida);

  return router;
}

export function crearRutasReportes(_servicio?: ServicioNotificaciones): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({ datos: [], total: 0 });
  });
  router.get('/dashboard', (_req, res) => {
    res.json({ totalSolicitudes: 0, montoTotal: 0 });
  });
  router.get('/anticipos', (_req, res) => {
    res.json({ datos: [], total: 0 });
  });
  return router;
}

export { ControladorNotificaciones };
