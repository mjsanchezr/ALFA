import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';

const pendiente = noImplementado('CU-01 Solicitudes');

/** CU-01 Gestión de solicitudes de anticipo. Responsable: Mario Sánchez. */
export function crearRutasSolicitudes(): Router {
  const r = Router();
  const empleado = requerirRol('EMPLEADO');
  const rrhh = requerirRol('ADMIN_RRHH');
  const tesoreria = requerirRol('TESORERIA');
  const duenoORrhh = requerirRol('EMPLEADO', 'ADMIN_RRHH');

  // El listado se filtra según el rol: el empleado ve las suyas; RRHH, Tesorería
  // y Finanzas ven las de su empresa.
  r.get('/', pendiente);
  r.post('/', empleado, pendiente);
  r.get('/:id', pendiente);
  r.patch('/:id', empleado, pendiente); // editar borrador
  r.post('/:id/soportes', empleado, pendiente);
  r.get('/:id/soportes/:soporteId', duenoORrhh, pendiente); // RNF-03, auditado
  r.post('/:id/enviar', empleado, pendiente);
  r.post('/:id/cancelar', empleado, pendiente);
  r.patch('/:id/decision', rrhh, pendiente);
  r.post('/:id/confirmacion-pago', tesoreria, pendiente);
  return r;
}
