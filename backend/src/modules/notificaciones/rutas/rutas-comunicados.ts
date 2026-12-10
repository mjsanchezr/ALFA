/**
 * Rutas HTTP de las notificaciones de RRHH al personal (capa de rutas). Valida la entrada con
 * zod y delega en `ServicioComunicados`; no contiene reglas de negocio. Se monta en `app`.
 *
 * Diagramas: componentes (33), notificaciones/rutas (src > modules > notificaciones); clases (21),
 *   caja «control» RouterComunicados.
 */
import { Router } from 'express';
import { z } from 'zod';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { requerirRol } from '../../../shared/middleware/autenticacion';
import type { ContextoComunicados } from '../contexto';
import { ServicioComunicados } from '../servicios/servicio-comunicados';

/**
 * Valida el título de una notificación: texto obligatorio, sin espacios en los bordes y de 200
 * caracteres como máximo.
 */
const titulo = z.string().trim().min(1, 'Escribe un título').max(200, 'Máximo 200 caracteres');
/**
 * Valida el mensaje de una notificación: texto obligatorio, sin espacios en los bordes y de 2000
 * caracteres como máximo.
 */
const mensaje = z.string().trim().min(1, 'Escribe el mensaje').max(2000, 'Máximo 2000 caracteres');

/** Cuerpo para crear: título y mensaje obligatorios; `strict` rechaza campos desconocidos. */
const esquemaNuevo = z.object({ titulo, mensaje }).strict();
/** Cuerpo para modificar: cualquiera de los dos campos, pero al menos uno. */
const esquemaCambios = z
  .object({ titulo, mensaje })
  .partial()
  .strict()
  .refine((c) => Object.keys(c).length > 0, 'No hay cambios');

/**
 * Épica Gestión de notificaciones (Brief v1.1): notificaciones de RRHH para todo el personal.
 * RRHH las crea, consulta, modifica y elimina; cualquier persona de la empresa las ve en su
 * bandeja y las marca como leídas. Responsable: José Berroterán.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 * Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
 *   notificaciones).
 */
export function crearRutasComunicados(ctx: ContextoComunicados): Router {
  const r = Router();
  const servicio = new ServicioComunicados(ctx.db, ctx.deps, ctx.correo);
  // Solo ADMIN_RRHH crea, lista las enviadas, modifica y elimina; el resto de rutas las usa todo el personal.
  const rrhh = requerirRol('ADMIN_RRHH');

  // [CONSULTAR NOTIFICACIÓN (ARRASTRE) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.listarEnviadas(...)`
  // Secuencia: [NOT-02.05] recorrido «Listar las notificaciones enviadas» (GET /api/comunicados),
  //   paso 5 de 12.
  //   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
  //   Antes:   NOT-02.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: NOT-02.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
  //   notificaciones).
  r.get('/', rrhh, async (req, res) => {
    res.json(await servicio.listarEnviadas(req.usuario!, leerPaginacion(req.query)));
  });

  // [CREAR NOTIFICACIÓN (ARRASTRE) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.crear(...)`
  // Secuencia: [NOT-01.05] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
  //   paso 5 de 13.
  //   Historia Crear notificación (Gestión de notificaciones, primer Sprint). Diagrama de secuencia
  //     12, mensaje 9.
  //   Antes:   NOT-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: NOT-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
  //   notificaciones).
  r.post('/', rrhh, async (req, res) => {
    res.status(201).json(await servicio.crear(req.usuario!, esquemaNuevo.parse(req.body)));
  });

  // Antes de /:id para que «recibidos» no se tome como un id.
  // [CONSULTAR NOTIFICACIÓN (PERSONAL) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.listarRecibidas(...)`
  // Secuencia: [NOT-03.05] recorrido «Listar las notificaciones recibidas» (GET
  //   /api/comunicados/recibidos), paso 5 de 10.
  //   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
  //   Antes:   NOT-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: NOT-03.06 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
  // Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
  //   notificaciones).
  r.get('/recibidos', async (req, res) => {
    res.json(await servicio.listarRecibidas(req.usuario!, leerPaginacion(req.query)));
  });

  /**
   * Cualquier persona de la empresa marca como leída una notificación de RRHH. Repetirlo no cambia
   * nada.
   *
   * Secuencia: [NOT-04.05] recorrido «Marcar la notificación como leída» (PATCH
   *   /api/comunicados/:id/leido), paso 5 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-04.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: NOT-04.06 backend/src/shared/http/ids.ts:48 (idDeRuta)
   * Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
   *   notificaciones).
   */
  r.patch('/:id/leido', async (req, res) => {
    res.json(await servicio.marcarLeido(req.usuario!, idDeRuta(req)));
  });

  // [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 3 RUTA BACKEND] Viene de `modificarComunicado` (`notificaciones/api.ts`).
  // Exige rol `ADMIN_RRHH`, valida UUID y body con Zod (`esquemaCambios`) -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.modificar(...)`.
  // Secuencia: [NOT-07.05] recorrido «Guardar los cambios de la notificación» (PUT
  //   /api/comunicados/:id), paso 5 de 17.
  //   Historia Modificar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   NOT-07.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: NOT-07.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
  //   notificaciones).
  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.modificar(req.usuario!, id, esquemaCambios.parse(req.body)));
  });

  // [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 3 RUTA BACKEND] Viene de `eliminarComunicado` (`notificaciones/api.ts`).
  // Exige rol `ADMIN_RRHH` y valida UUID -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.eliminar(...)`.
  // Secuencia: [NOT-08.05] recorrido «Eliminar la notificación» (DELETE /api/comunicados/:id), paso
  //   5 de 15.
  //   Historia Eliminar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   NOT-08.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: NOT-08.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterComunicados, fila «Controladores», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
  //   notificaciones).
  r.delete('/:id', rrhh, async (req, res) => {
    await servicio.eliminar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  return r;
}
