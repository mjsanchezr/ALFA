import type { Request, Response } from 'express';
import { Router } from 'express';
import type { ServicioSaldos } from './servicioSaldos';

export function crearRutasSaldos(servicioSaldos: ServicioSaldos): Router {
  const router = Router();

  router.get('/empleados/:id/saldos', async (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const saldoInfo = await servicioSaldos.obtenerSaldo(id);

      return res.status(200).json({
        ok: true,
        datos: {
          empleadoId: saldoInfo.empleadoId,
          salarioMensual: (saldoInfo.salarioMensualCentimos / 100).toFixed(2),
          antiguedadMeses: saldoInfo.antiguedadMeses,
          garantia: (saldoInfo.garantiaCentimos / 100).toFixed(2),
          tope: (saldoInfo.topeCentimos / 100).toFixed(2),
          pagado: (saldoInfo.pagadoCentimos / 100).toFixed(2),
          comprometido: (saldoInfo.comprometidoCentimos / 100).toFixed(2),
          saldoDisponible: (saldoInfo.saldoDisponibleCentimos / 100).toFixed(2),
          centimos: saldoInfo,
        },
      });
    } catch (error: unknown) {
      const err = error as Error;
      if (err.message === 'EMPLEADO_NO_ENCONTRADO') {
        return res
          .status(404)
          .json({ ok: false, codigo: 'EMPLEADO_NO_ENCONTRADO', mensaje: 'El empleado no existe.' });
      }
      return res
        .status(500)
        .json({ ok: false, codigo: 'ERROR_INTERNO', mensaje: 'Error al calcular el saldo.' });
    }
  });

  return router;
}
