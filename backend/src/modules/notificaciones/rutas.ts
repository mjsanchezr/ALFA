import { Router } from 'express';
import type { CodigoTipoAnticipo, EstadoSolicitud, Monto } from '@alfa/shared';
import type { Dependencias } from '../../dependencias';
import { noImplementado } from '../../shared/http/errores';
import { empresaDelUsuario, requerirRol } from '../../shared/middleware/autenticacion';

const pendiente = noImplementado('CU-04 Notificaciones');

/** CU-04 Gestión de notificaciones. Responsable: José Berroterán. */
export function crearRutasNotificaciones(): Router {
  const r = Router();
  r.get('/', pendiente); // bandeja del usuario autenticado
  r.patch('/:id/leida', pendiente);
  return r;
}

/** Respuesta del dashboard (RF-REP-01); coincide con el esquema Dashboard de openapi.yaml. */
interface Dashboard {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: Monto }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: Monto }[];
}

/** Dashboard y reportes (RF-REP-01, RF-REP-02). */
export function crearRutasReportes(deps: Dependencias): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');

  // RF-REP-01: conteos y montos por estado y por tipo, solo de la empresa del usuario (RN-13).
  r.get('/dashboard', lectores, async (req, res) => {
    const empresaId = empresaDelUsuario(req.usuario!);
    const resumen = await deps.solicitudes.resumenPorEstadoYTipo(empresaId);

    // Los tipos son datos de CU-02: se traduce cada tipoId a su código por el contrato.
    const porTipo = await Promise.all(
      resumen.porTipo.map(async (t) => {
        const tipo = await deps.empresas.obtenerTipoAnticipo(empresaId, t.tipoId);
        return tipo ? { codigo: tipo.codigo, cantidad: t.cantidad, monto: t.monto } : null;
      }),
    );

    const dashboard: Dashboard = {
      porEstado: resumen.porEstado.map((e) => ({
        estado: e.estado,
        cantidad: e.cantidad,
        monto: e.monto,
      })),
      porTipo: porTipo.filter((t): t is NonNullable<typeof t> => t !== null),
    };
    res.json(dashboard);
  });

  r.get('/anticipos', lectores, pendiente);
  return r;
}
