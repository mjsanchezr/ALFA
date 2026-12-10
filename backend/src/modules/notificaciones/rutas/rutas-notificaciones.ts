/**
 * Rutas HTTP de CU-04: bandeja de avisos del usuario (`/notificaciones`). Capa de rutas: valida
 * la entrada y delega en los servicios. Se monta en `app`.
 * El dashboard de reportes (`/reportes`) se quitó en el Sprint 2: lo reemplaza «Consultar
 * solicitudes» (`GET /solicitudes/totales`), en el módulo de solicitudes.
 */
import { Router } from 'express';
import { z } from 'zod';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import type { ContextoNotificaciones } from '../contexto';
import { ServicioBandeja } from '../servicios/servicio-bandeja';

/** Filtro opcional `?leida=true|false` de la bandeja; se convierte a booleano. */
const esquemaFiltros = z.object({
  leida: z
    .enum(['true', 'false'], 'leida debe ser true o false')
    .transform((v) => v === 'true')
    .optional(),
});

/** CU-04 Bandeja de avisos del usuario autenticado. Responsable: José Berroterán. */
export function crearRutasNotificaciones(ctx: ContextoNotificaciones): Router {
  const r = Router();
  const servicio = new ServicioBandeja(ctx.db);

  r.get('/', async (req, res) => {
    const { leida } = esquemaFiltros.parse(req.query);
    res.json(await servicio.listar(req.usuario!, leerPaginacion(req.query), leida));
  });

  r.patch('/:id/leida', async (req, res) => {
    res.json(await servicio.marcarLeida(req.usuario!, idDeRuta(req)));
  });

  return r;
}
