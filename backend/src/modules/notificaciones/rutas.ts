import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';

const pendiente = noImplementado('CU-04 Notificaciones');

/** CU-04 Gestión de notificaciones. Responsable: José Berroterán. */
export function crearRutasNotificaciones(): Router {
  const r = Router();
  r.get('/', pendiente); // bandeja del usuario autenticado
  r.patch('/:id/leida', pendiente);
  return r;
}

/** Dashboard y reportes (RF-REP-01, RF-REP-02). */
export function crearRutasReportes(): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');
  r.get('/dashboard', lectores, pendiente);
  r.get('/anticipos', lectores, pendiente);
  return r;
}
