/**
 * Rutas HTTP de CU-04: bandeja de avisos del usuario (`/notificaciones`). Capa de rutas: valida
 * la entrada y delega en los servicios. Se monta en `app`.
 * El dashboard de reportes (`/reportes`) se quitó en el Sprint 2: lo reemplaza «Consultar
 * solicitudes» (`GET /solicitudes/totales`), en el módulo de solicitudes.
 *
 * Diagramas: componentes (33), notificaciones/rutas (src > modules > notificaciones); clases (21),
 *   caja «control» RouterNotificaciones.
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

/**
 * CU-04 Bandeja de avisos del usuario autenticado. Responsable: José Berroterán.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «control» RouterNotificaciones, fila «Controladores», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
 *   notificaciones).
 */
export function crearRutasNotificaciones(ctx: ContextoNotificaciones): Router {
  const r = Router();
  const servicio = new ServicioBandeja(ctx.db);

  /**
   * Lista, por páginas, los avisos de la bandeja del usuario autenticado, del más reciente al más
   * antiguo, con filtro opcional por leídos o no leídos.
   *
   * Secuencia: [NOT-05.05] recorrido «Listar los avisos de las solicitudes» (GET
   *   /api/notificaciones), paso 5 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-05.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: NOT-05.06 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   * Diagramas: clases (21), caja «control» RouterNotificaciones, fila «Controladores», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
   *   notificaciones).
   */
  r.get('/', async (req, res) => {
    const { leida } = esquemaFiltros.parse(req.query);
    res.json(await servicio.listar(req.usuario!, leerPaginacion(req.query), leida));
  });

  /**
   * Marca como leído un aviso de la bandeja del propio usuario. Repetirlo no cambia nada.
   *
   * Secuencia: [NOT-06.05] recorrido «Marcar el aviso como leído» (PATCH
   *   /api/notificaciones/:id/leida), paso 5 de 9.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-06.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: NOT-06.06 backend/src/shared/http/ids.ts:48 (idDeRuta)
   * Diagramas: clases (21), caja «control» RouterNotificaciones, fila «Controladores», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/rutas (src > modules >
   *   notificaciones).
   */
  r.patch('/:id/leida', async (req, res) => {
    res.json(await servicio.marcarLeida(req.usuario!, idDeRuta(req)));
  });

  return r;
}
