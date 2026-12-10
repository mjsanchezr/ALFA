/**
 * Capa de rutas HTTP de CU-03: valida la entrada con zod, exige el rol y delega en los servicios.
 * No contiene reglas de negocio. Se monta bajo /api/empleados con un usuario ya autenticado.
 *
 * Diagramas: componentes (33), empleados/rutas (src > modules > empleados); clases (21), caja
 *   «control» RouterEmpleados.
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

/**
 * CU-03 Gestión de empleados. Responsable: Miguel Goncalves.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 * Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna «Empleados
 *   (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
 */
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
  // Secuencia: [EMP-03.05] recorrido «Listar los empleados» (GET /api/empleados), paso 5 de 12.
  //   Historia Consultar empleado (Gestión de empleados, primer Sprint).
  //   Antes:   EMP-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.get('/', rrhh, async (req, res) => {
    const filtros = esquemaFiltrosEmpleados.parse(req.query);
    res.json(await gestion.listar(req.usuario!, filtros, leerPaginacion(req.query)));
  });
  // Registra un empleado y calcula su saldo inicial.
  // Secuencia: [EMP-01.05] recorrido «Registrar al empleado» (POST /api/empleados), paso 5 de 28.
  //   Historia Registrar empleado (Gestión de empleados, primer Sprint). Diagrama de secuencia 10,
  //     mensaje 10.
  //   Antes:   EMP-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.post('/', rrhh, async (req, res) => {
    const datos = esquemaEmpleadoNuevo.parse(req.body);
    res.status(201).json(await gestion.registrar(req.usuario!, datos));
  });
  /**
   * Importación de empleados por RRHH: todavía no está construida (Fase 2) y responde 501.
   *
   * Secuencia: [EMP-02.02] recorrido «Importar empleados (sin implementar, responde 501)» (POST
   *   /api/empleados/importar), paso 2 de 3.
   *   Historia Registrar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-02.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: EMP-02.03 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   * Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
   */
  r.post('/importar', rrhh, pendiente); // Fase 2 (RF-EML-05)
  // RRHH ve a cualquiera de su empresa; el empleado, solo a sí mismo.
  // Secuencia: [EMP-04.05] recorrido «Ver los datos de un empleado» (GET /api/empleados/:id), paso
  //   5 de 12.
  //   Historia Consultar empleado (Gestión de empleados, primer Sprint).
  //   Antes:   EMP-04.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-04.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.get('/:id', rrhhOEmpleado, async (req, res) => {
    res.json(await gestion.obtener(req.usuario!, idDeRuta(req)));
  });
  // Modifica datos del empleado (la cédula no se puede cambiar).
  // [HU 5 SPRINT 2: MODIFICAR EMPLEADO - PASO 3 RUTA BACKEND] Viene de `modificarEmpleado` (`empleados/api.ts`).
  // Exige rol `ADMIN_RRHH`, valida UUID y body con Zod (`esquemaEmpleadoCambios` en `dominio/esquemas.ts`)
  // -> SALTA A: `servicios/servicio-gestion-empleados.ts` -> `gestion.modificar(...)`.
  // Secuencia: [EMP-06.05] recorrido «Guardar los cambios del empleado» (PUT /api/empleados/:id),
  //   paso 5 de 34.
  //   Historia Modificar empleado (Gestión de empleados, segundo Sprint).
  //   Antes:   EMP-06.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-06.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    const cambios = esquemaEmpleadoCambios.parse(req.body);
    res.json(await gestion.modificar(req.usuario!, id, cambios));
  });
  // "Eliminar" desactiva al empleado; no borra datos (RN-14).
  // [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 3 RUTA BACKEND] Viene de `desactivarEmpleado` (`empleados/api.ts`).
  // Exige rol `ADMIN_RRHH` y valida UUID -> SALTA A: `servicios/servicio-gestion-empleados.ts` -> `gestion.desactivar(...)`.
  // Secuencia: [EMP-07.05] recorrido «Desactivar al empleado» (DELETE /api/empleados/:id), paso 5
  //   de 14.
  //   Historia Eliminar empleado (Gestión de empleados, segundo Sprint).
  //   Antes:   EMP-07.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-07.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.delete('/:id', rrhh, async (req, res) => {
    await gestion.desactivar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  // RF-EML-03: saldo por tipo de anticipo, recalculado con lo pagado y comprometido de CU-01.
  // Secuencia: [EMP-05.05] recorrido «Ver el saldo disponible del empleado» (GET
  //   /api/empleados/:id/saldos), paso 5 de 23.
  //   Historia Consultar empleado (Gestión de empleados, primer Sprint).
  //   Antes:   EMP-05.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMP-05.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpleados, fila «Controladores», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/rutas (src > modules > empleados).
  r.get('/:id/saldos', rrhhOEmpleado, async (req, res) => {
    const usuario = req.usuario!;
    const empleado = await gestion.cargarEmpleadoAutorizado(usuario, String(req.params.id));
    res.json(await servicio.listarSaldos(empresaDelUsuario(usuario), empleado.id));
  });
  return r;
}
