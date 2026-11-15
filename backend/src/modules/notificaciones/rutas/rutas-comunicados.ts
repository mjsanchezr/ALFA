import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { Dependencias } from '../../../dependencias';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { requerirRol } from '../../../shared/middleware/autenticacion';
import { ServicioComunicados, type EnviadorDeCorreo } from '../servicios/servicio-comunicados';

/** Lo que necesitan las rutas de las notificaciones de RRHH. */
export interface ContextoComunicados {
  db: Pool;
  deps: Dependencias;
  correo?: EnviadorDeCorreo;
}

const titulo = z.string().trim().min(1, 'Escribe un título').max(200, 'Máximo 200 caracteres');
const mensaje = z.string().trim().min(1, 'Escribe el mensaje').max(2000, 'Máximo 2000 caracteres');

const esquemaNuevo = z.object({ titulo, mensaje }).strict();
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
  const rrhh = requerirRol('ADMIN_RRHH');

  r.get('/', rrhh, async (req, res) => {
    res.json(await servicio.listarEnviadas(req.usuario!, leerPaginacion(req.query)));
  });

  r.post('/', rrhh, async (req, res) => {
    res.status(201).json(await servicio.crear(req.usuario!, esquemaNuevo.parse(req.body)));
  });

  // Antes de /:id para que «recibidos» no se tome como un id.
  r.get('/recibidos', async (req, res) => {
    res.json(await servicio.listarRecibidas(req.usuario!, leerPaginacion(req.query)));
  });

  r.patch('/:id/leido', async (req, res) => {
    res.json(await servicio.marcarLeido(req.usuario!, idDeRuta(req)));
  });

  r.put('/:id', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.modificar(req.usuario!, id, esquemaCambios.parse(req.body)));
  });

  r.delete('/:id', rrhh, async (req, res) => {
    await servicio.eliminar(req.usuario!, idDeRuta(req));
    res.status(204).end();
  });

  return r;
}
