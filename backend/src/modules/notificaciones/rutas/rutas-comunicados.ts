/**
 * Rutas HTTP de las notificaciones de RRHH al personal (capa de rutas). Valida la entrada con
 * zod y delega en `ServicioComunicados`; no contiene reglas de negocio. Se monta en `app`.
 */
import { Router } from 'express';
import { z } from 'zod';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { requerirRol } from '../../../shared/middleware/autenticacion';
import type { ContextoComunicados } from '../contexto';
import { ServicioComunicados } from '../servicios/servicio-comunicados';

const titulo = z.string().trim().min(1, 'Escribe un título').max(200, 'Máximo 200 caracteres');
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
 */
export function crearRutasComunicados(ctx: ContextoComunicados): Router {
  const r = Router();
  const servicio = new ServicioComunicados(ctx.db, ctx.deps, ctx.correo);
  // Solo ADMIN_RRHH crea, lista las enviadas, modifica y elimina; el resto de rutas las usa todo el personal.
  const rrhh = requerirRol('ADMIN_RRHH');

  // [CONSULTAR NOTIFICACIÓN (ARRASTRE) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.listarEnviadas(...)`
  r.get('/', rrhh, async (req, res) => {
    res.json(await servicio.listarEnviadas(req.usuario!, leerPaginacion(req.query)));
  });

  // [CREAR NOTIFICACIÓN (ARRASTRE) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.crear(...)`
  r.post('/', rrhh, async (req, res) => {
    res.status(201).json(await servicio.crear(req.usuario!, esquemaNuevo.parse(req.body)));
  });

  // Antes de /:id para que «recibidos» no se tome como un id.
  // [CONSULTAR NOTIFICACIÓN (PERSONAL) - PASO 3 RUTA BACKEND] -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.listarRecibidas(...)`
  r.get('/recibidos', async (req, res) => {
    res.json(await servicio.listarRecibidas(req.usuario!, leerPaginacion(req.query)));
  });

  r.patch('/:id/leido', async (req, res) => {
    res.json(await servicio.marcarLeido(req.usuario!, idDeRuta(req)));
  });

  // [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 3 RUTA BACKEND] Viene de `modificarComunicado` (`notificaciones/api.ts`).
  // Exige rol `ADMIN_RRHH`, valida UUID y body con Zod (`esquemaCambios`) -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.modificar(...)`.
  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.modificar(req.usuario!, id, esquemaCambios.parse(req.body)));
  });

  // [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 3 RUTA BACKEND] Viene de `eliminarComunicado` (`notificaciones/api.ts`).
  // Exige rol `ADMIN_RRHH` y valida UUID -> SALTA A: `servicios/servicio-comunicados.ts` -> `servicio.eliminar(...)`.
  r.delete('/:id', rrhh, async (req, res) => {
    await servicio.eliminar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  return r;
}
