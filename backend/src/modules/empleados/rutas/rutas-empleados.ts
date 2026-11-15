import { Router } from 'express';
import { noImplementado } from '../../../shared/http/errores';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { empresaDelUsuario, requerirRol } from '../../../shared/middleware/autenticacion';
import { cargarEmpleadoAutorizado } from '../servicios/acceso';
import type { ContextoEmpleados } from '../contexto';
import {
  esquemaEmpleadoCambios,
  esquemaEmpleadoNuevo,
  esquemaFiltrosEmpleados,
} from '../dominio/esquemas';
import { ServicioEmpleadosPg } from '../servicios/servicio-empleados-pg';
import { ServicioGestionEmpleados } from '../servicios/servicio-gestion-empleados';

const pendiente = noImplementado('CU-03 Empleados');

/** CU-03 Gestión de empleados. Responsable: Miguel Goncalves. */
export function crearRutasEmpleados(ctx: ContextoEmpleados): Router {
  const r = Router();
  const servicio = new ServicioEmpleadosPg(ctx.db, () => ctx.deps);
  const gestion = new ServicioGestionEmpleados(ctx);
  const rrhh = requerirRol('ADMIN_RRHH');
  // El empleado solo consulta sus propios datos y saldo (RF-EML-04):
  // `cargarEmpleadoAutorizado` verifica que sea él mismo.
  const rrhhOEmpleado = requerirRol('ADMIN_RRHH', 'EMPLEADO');

  r.get('/', rrhh, async (req, res) => {
    const filtros = esquemaFiltrosEmpleados.parse(req.query);
    res.json(await gestion.listar(req.usuario!, filtros, leerPaginacion(req.query)));
  });
  r.post('/', rrhh, async (req, res) => {
    const datos = esquemaEmpleadoNuevo.parse(req.body);
    res.status(201).json(await gestion.registrar(req.usuario!, datos));
  });
  r.post('/importar', rrhh, pendiente); // Fase 2 (RF-EML-05)
  r.get('/:id', rrhhOEmpleado, async (req, res) => {
    res.json(await gestion.obtener(req.usuario!, idDeRuta(req)));
  });
  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    const cambios = esquemaEmpleadoCambios.parse(req.body);
    res.json(await gestion.modificar(req.usuario!, id, cambios));
  });
  r.delete('/:id', rrhh, async (req, res) => {
    await gestion.desactivar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  // RF-EML-03: saldo por tipo de anticipo, recalculado con lo pagado y comprometido de CU-01.
  r.get('/:id/saldos', rrhhOEmpleado, async (req, res) => {
    const usuario = req.usuario!;
    const empleado = await cargarEmpleadoAutorizado(ctx.db, usuario, String(req.params.id));
    res.json(await servicio.listarSaldos(empresaDelUsuario(usuario), empleado.id));
  });
  return r;
}
