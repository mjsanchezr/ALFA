import type { Request, Response, NextFunction } from 'express';
import type { ServicioNotificaciones } from './contrato';

interface SolicitudAutenticada extends Request {
  empresa_id?: string;
}

export class ControladorNotificaciones {
  constructor(private readonly servicio: ServicioNotificaciones) {}

  obtenerNotificaciones = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const reqAuth = req as SolicitudAutenticada;
      const empresaId = reqAuth.empresa_id;
      const usuarioId = reqAuth.usuario?.id;

      const pagina = Math.max(1, parseInt(req.query.pagina as string, 10) || 1);
      const limite = Math.max(1, parseInt(req.query.limite as string, 10) || 10);

      const resultado = await this.servicio.listarPorUsuario({
        empresaId,
        usuarioId,
        pagina,
        limite,
      });

      res.status(200).json({
        datos: resultado.items,
        paginacion: {
          pagina,
          limite,
          totalItems: resultado.total,
          totalPaginas: Math.ceil(resultado.total / limite),
        },
        totalNoLeidas: resultado.totalNoLeidas,
      });
    } catch (error) {
      next(error);
    }
  };

  marcarComoLeida = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const reqAuth = req as SolicitudAutenticada;
      const empresaId = reqAuth.empresa_id;
      const usuarioId = reqAuth.usuario?.id;
      const id = String(req.params.id || '');

      const notificacionActualizada = await this.servicio.marcarComoLeida({
        id,
        empresaId,
        usuarioId,
      });

      res.status(200).json(notificacionActualizada);
    } catch (error) {
      next(error);
    }
  };
}
