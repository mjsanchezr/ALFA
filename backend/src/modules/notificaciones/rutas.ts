import { Router } from 'express';
import { z } from 'zod';
import { noImplementado } from '../../shared/http/errores';
import { idDeRuta } from '../../shared/http/ids';
import { leerPaginacion } from '../../shared/http/paginacion';
import { requerirRol } from '../../shared/middleware/autenticacion';
import type { ContextoNotificaciones } from './contexto';
import { ServicioBandeja } from './servicio-bandeja';

const pendiente = noImplementado('CU-04 Notificaciones');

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

/** Dashboard y reportes (RF-REP-01, RF-REP-02). */
export function crearRutasReportes(): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');
  r.get('/dashboard', lectores, pendiente);
  r.get('/anticipos', lectores, pendiente);
  return r;
}
