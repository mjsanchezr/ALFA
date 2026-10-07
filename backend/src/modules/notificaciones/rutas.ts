import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { idDeRuta } from '../../shared/http/ids';
import { leerPaginacion, paginar } from '../../shared/http/paginacion';
import { empresaDelUsuario, requerirRol } from '../../shared/middleware/autenticacion';
import type { ServicioNotificaciones } from './contrato';

/** "true"/"false" en la query → boolean; cualquier otra cosa se ignora (RF-NOT-05). */
function leerLeida(valor: unknown): boolean | undefined {
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  return undefined;
}

/** CU-04 Gestión de notificaciones. Responsable: José Berroterán. */
export function crearRutasNotificaciones(servicio: ServicioNotificaciones): Router {
  const r = Router();

  // Bandeja del usuario autenticado, paginada y con el total de no leídos (RF-NOT-05).
  r.get('/', async (req, res) => {
    const usuario = req.usuario!;
    const empresaId = empresaDelUsuario(usuario);
    const p = leerPaginacion(req.query);
    const { datos, total, noLeidas } = await servicio.listarPorUsuario({
      empresaId,
      usuarioId: usuario.id,
      pagina: p.pagina,
      tamanoPagina: p.tamanoPagina,
      offset: p.offset,
      leida: leerLeida(req.query.leida),
    });
    res.json({ ...paginar(datos, total, p), noLeidas });
  });

  r.patch('/:id/leida', async (req, res) => {
    const usuario = req.usuario!;
    const empresaId = empresaDelUsuario(usuario);
    const notificacion = await servicio.marcarComoLeida({
      id: idDeRuta(req),
      empresaId,
      usuarioId: usuario.id,
    });
    res.json(notificacion);
  });

  return r;
}

const pendiente = noImplementado('CU-04 Notificaciones');

/** Dashboard y reportes (RF-REP-01, RF-REP-02). */
export function crearRutasReportes(): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');
  r.get('/dashboard', lectores, pendiente);
  r.get('/anticipos', lectores, pendiente);
  return r;
}
