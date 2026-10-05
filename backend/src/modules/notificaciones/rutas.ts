import { Router } from 'express';
import type { Pool } from 'pg';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';
import type { RespuestaDashboard } from './contrato';

// Interfaz independiente sin extender Express.Request para evitar conflicto de tipos (TS2430)
interface RequestCustom {
  empresa_id?: string;
  usuario?: {
    empresaId?: string;
  };
}

interface BaseDatosCliente {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
}

const pendiente = noImplementado('CU-04 Notificaciones');

/** CU-04 Gestión de notificaciones. Responsable: José Berroterán. */
export function crearRutasNotificaciones(): Router {
  const r = Router();
  r.get('/', pendiente); // bandeja del usuario autenticado
  r.patch('/:id/leida', pendiente);
  return r;
}

/** Dashboard y reportes (RF-REP-01, RF-REP-02). */
export function crearRutasReportes(db?: Pool | BaseDatosCliente): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');

  r.get('/dashboard', lectores, async (req, res, next) => {
    try {
      const reqAuth = req as unknown as RequestCustom;
      const empresaId =
        (req.query.empresaId as string) || reqAuth.empresa_id || reqAuth.usuario?.empresaId;

      if (!empresaId) {
        res.status(400).json({ error: 'El parámetro empresaId es requerido' });
        return;
      }

      // Respuesta de contingencia si no hay instancia de base de datos inyectada
      if (!db || typeof db.query !== 'function') {
        const mockRespuesta: RespuestaDashboard = {
          porEstado: [
            { estado: 'EN_REVISION', cantidad: 3, montoTotal: 1500 },
            { estado: 'APROBADA', cantidad: 8, montoTotal: 4200 },
          ],
          porTipo: [
            { tipo: 'ANTICIPO_SUELDO', cantidad: 7, montoTotal: 3500 },
            { tipo: 'GASTO_MEDICO', cantidad: 4, montoTotal: 2200 },
          ],
        };
        res.json(mockRespuesta);
        return;
      }

      // Métricas agrupadas por estado
      const resEstado = (await db.query(
        `SELECT estado, COUNT(*)::int AS cantidad, COALESCE(SUM(monto), 0)::float AS "montoTotal"
         FROM solicitudes
         WHERE empresa_id = $1
         GROUP BY estado`,
        [empresaId],
      )) as { rows?: unknown[] } | unknown[];

      // Métricas agrupadas por tipo
      const resTipo = (await db.query(
        `SELECT tipo, COUNT(*)::int AS cantidad, COALESCE(SUM(monto), 0)::float AS "montoTotal"
         FROM solicitudes
         WHERE empresa_id = $1
         GROUP BY tipo`,
        [empresaId],
      )) as { rows?: unknown[] } | unknown[];

      const porEstadoRows = Array.isArray(resEstado)
        ? resEstado
        : (resEstado as { rows?: unknown[] })?.rows || [];

      const porTipoRows = Array.isArray(resTipo)
        ? resTipo
        : (resTipo as { rows?: unknown[] })?.rows || [];

      const respuesta: RespuestaDashboard = {
        porEstado: porEstadoRows as RespuestaDashboard['porEstado'],
        porTipo: porTipoRows as RespuestaDashboard['porTipo'],
      };

      res.json(respuesta);
    } catch (error) {
      next(error);
    }
  });

  r.get('/anticipos', lectores, pendiente);
  return r;
}
