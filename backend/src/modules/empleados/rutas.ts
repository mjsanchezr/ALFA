import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';

const pendiente = noImplementado('CU-03 Empleados');

/** CU-03 Gestión de empleados. Responsable: Miguel Goncalves. */
export function crearRutasEmpleados(): Router {
  const r = Router();
  const rrhh = requerirRol('ADMIN_RRHH');
  // El empleado solo consulta sus propios datos y saldo (RF-EML-04);
  // la verificación de "es el mismo empleado" se hace en el servicio.
  const rrhhOEmpleado = requerirRol('ADMIN_RRHH', 'EMPLEADO');

  r.get('/', rrhh, pendiente);
  r.post('/', rrhh, pendiente);
  r.post('/importar', rrhh, pendiente); // Fase 2 (RF-EML-05)
  r.get('/:id', rrhhOEmpleado, pendiente);
  r.put('/:id', rrhh, pendiente);
  r.delete('/:id', rrhh, pendiente);
  r.get('/:id/saldos', rrhhOEmpleado, pendiente);
  return r;
}
