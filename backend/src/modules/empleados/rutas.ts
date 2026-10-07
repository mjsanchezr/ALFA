import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { empresaDelUsuario, requerirRol } from '../../shared/middleware/autenticacion';
import { cargarEmpleadoAutorizado } from './acceso';
import type { ContextoEmpleados } from './contexto';
import { ServicioEmpleadosPg } from './servicio';

const pendiente = noImplementado('CU-03 Empleados');

/** CU-03 Gestión de empleados. Responsable: Miguel Goncalves. */
export function crearRutasEmpleados(ctx: ContextoEmpleados): Router {
  const r = Router();
  const servicio = new ServicioEmpleadosPg(ctx.db, () => ctx.deps);
  const rrhh = requerirRol('ADMIN_RRHH');
  // El empleado solo consulta sus propios datos y saldo (RF-EML-04):
  // `cargarEmpleadoAutorizado` verifica que sea él mismo.
  const rrhhOEmpleado = requerirRol('ADMIN_RRHH', 'EMPLEADO');

  r.get('/', rrhh, pendiente);
  r.post('/', rrhh, pendiente);
  r.post('/importar', rrhh, pendiente); // Fase 2 (RF-EML-05)
  r.get('/:id', rrhhOEmpleado, pendiente);
  r.put('/:id', rrhh, pendiente);
  r.delete('/:id', rrhh, pendiente);

  // RF-EML-03: saldo por tipo de anticipo, recalculado con lo pagado y comprometido de CU-01.
  r.get('/:id/saldos', rrhhOEmpleado, async (req, res) => {
    const usuario = req.usuario!;
    const empleado = await cargarEmpleadoAutorizado(ctx.db, usuario, String(req.params.id));
    res.json(await servicio.listarSaldos(empresaDelUsuario(usuario), empleado.id));
  });
  return r;
}
