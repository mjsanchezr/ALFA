/**
 * Capa de rutas HTTP de CU-03: valida la entrada con zod, exige el rol y delega en los servicios.
 * No contiene reglas de negocio. Se monta bajo /api/empleados con un usuario ya autenticado.
 */

import { Router } from 'express';
import { noImplementado } from '../../../shared/http/errores';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { empresaDelUsuario, requerirRol } from '../../../shared/middleware/autenticacion';
import type { ContextoEmpleados } from '../contexto';
import {
  esquemaEmpleadoCambios,
  esquemaEmpleadoNuevo,
  esquemaFiltrosEmpleados,
} from '../dominio/esquemas';
import { ServicioEmpleadosPg } from '../servicios/servicio-empleados-pg';
import { ServicioGestionEmpleados } from '../servicios/servicio-gestion-empleados';

// Respuesta 501 para las rutas que aún no están construidas.
const pendiente = noImplementado('CU-03 Empleados');

/** CU-03 Gestión de empleados. Responsable: Miguel Goncalves. */
export function crearRutasEmpleados(ctx: ContextoEmpleados): Router {
  // `servicio` consulta saldos; `gestion` hace el alta, la modificación y la baja de empleados.
  const r = Router();
  const servicio = new ServicioEmpleadosPg(ctx.db, () => ctx.deps);
  const gestion = new ServicioGestionEmpleados(ctx);
  // Solo RRHH administra empleados; la empresa siempre sale del token, no de la URL.
  const rrhh = requerirRol('ADMIN_RRHH');
  // El empleado solo consulta sus propios datos y saldo (RF-EML-04):
  // `cargarEmpleadoAutorizado` verifica que sea él mismo.
  const rrhhOEmpleado = requerirRol('ADMIN_RRHH', 'EMPLEADO');

  // Listado paginado con búsqueda y filtros (solo RRHH).
  r.get('/', rrhh, async (req, res) => {
    const filtros = esquemaFiltrosEmpleados.parse(req.query);
    res.json(await gestion.listar(req.usuario!, filtros, leerPaginacion(req.query)));
  });
  // Registra un empleado y calcula su saldo inicial.
  r.post('/', rrhh, async (req, res) => {
    const datos = esquemaEmpleadoNuevo.parse(req.body);
    res.status(201).json(await gestion.registrar(req.usuario!, datos));
  });
  r.post('/importar', rrhh, pendiente); // Fase 2 (RF-EML-05)
  // RRHH ve a cualquiera de su empresa; el empleado, solo a sí mismo.
  r.get('/:id', rrhhOEmpleado, async (req, res) => {
    res.json(await gestion.obtener(req.usuario!, idDeRuta(req)));
  });
  // Modifica datos del empleado (la cédula no se puede cambiar).
  // [HU 5 SPRINT 2: MODIFICAR EMPLEADO - PASO 3 RUTA BACKEND] Viene de `modificarEmpleado` (`empleados/api.ts`).
  // Exige rol `ADMIN_RRHH`, valida UUID y body con Zod (`esquemaEmpleadoCambios` en `dominio/esquemas.ts`)
  // -> SALTA A: `servicios/servicio-gestion-empleados.ts` -> `gestion.modificar(...)`.
  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    const cambios = esquemaEmpleadoCambios.parse(req.body);
    res.json(await gestion.modificar(req.usuario!, id, cambios));
  });
  // "Eliminar" desactiva al empleado; no borra datos (RN-14).
  // [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 3 RUTA BACKEND] Viene de `desactivarEmpleado` (`empleados/api.ts`).
  // Exige rol `ADMIN_RRHH` y valida UUID -> SALTA A: `servicios/servicio-gestion-empleados.ts` -> `gestion.desactivar(...)`.
  r.delete('/:id', rrhh, async (req, res) => {
    await gestion.desactivar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  // RF-EML-03: saldo por tipo de anticipo, recalculado con lo pagado y comprometido de CU-01.
  r.get('/:id/saldos', rrhhOEmpleado, async (req, res) => {
    const usuario = req.usuario!;
    const empleado = await gestion.cargarEmpleadoAutorizado(usuario, String(req.params.id));
    res.json(await servicio.listarSaldos(empresaDelUsuario(usuario), empleado.id));
  });
  return r;
}
