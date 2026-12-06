/**
 * Rutas HTTP de CU-04: bandeja de avisos del usuario (`/notificaciones`) y dashboard de
 * reportes (`/reportes`). Capa de rutas: valida la entrada y delega en los servicios.
 * Se monta en `app`.
 */
import { Router } from 'express';
import { z } from 'zod';
import {
  CODIGOS_TIPO_ANTICIPO,
  ESTADOS_SOLICITUD,
  type CodigoTipoAnticipo,
  type EstadoSolicitud,
  type Monto,
} from '@alfa/shared';
import type { Dependencias } from '../../../dependencias';
import { noImplementado } from '../../../shared/http/errores';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { empresaDelUsuario, requerirRol } from '../../../shared/middleware/autenticacion';
import type { ContextoNotificaciones } from '../contexto';
import { ServicioBandeja } from '../servicios/servicio-bandeja';

/** Manejador que responde 501: marca los reportes que aún no están implementados. */
const pendiente = noImplementado('CU-04 Notificaciones');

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

/** Respuesta de `GET /reportes/dashboard`: es el esquema `Dashboard` de docs/api/openapi.yaml. */
interface Dashboard {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: Monto }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: Monto }[];
}

/**
 * Arma el dashboard de una empresa (RF-REP-01) con el resumen de CU-01 y los tipos de CU-02.
 * Solo traduce y ordena: no calcula ni inventa nada, y los montos pasan tal como llegan
 * (texto con dos decimales, exacto al céntimo). Si algo falla, el error sube al cliente.
 */
async function armarDashboard(deps: Dependencias, empresaId: string): Promise<Dashboard> {
  const resumen = await deps.solicitudes.resumenPorEstadoYTipo(empresaId);

  const porEstado = resumen.porEstado
    .map(({ estado, cantidad, monto }) => ({ estado, cantidad, monto }))
    .sort((a, b) => ESTADOS_SOLICITUD.indexOf(a.estado) - ESTADOS_SOLICITUD.indexOf(b.estado));

  // Los tipos de anticipo son datos de CU-02: el resumen trae el id y el código se pide por su contrato.
  // Se consulta el tipo de cada fila en paralelo para obtener su código.
  const filas = await Promise.all(
    resumen.porTipo.map(async (fila) => ({
      fila,
      tipo: await deps.empresas.obtenerTipoAnticipo(empresaId, fila.tipoId),
    })),
  );
  const porTipo: Dashboard['porTipo'] = [];
  for (const { fila, tipo } of filas) {
    if (!tipo) {
      // No se inventa un código: la fila se omite y queda constancia en el registro.
      console.warn(
        `[reportes] el tipo de anticipo ${fila.tipoId} de la empresa ${empresaId} ya no se encuentra: se omite del dashboard`,
      );
      continue;
    }
    porTipo.push({ codigo: tipo.codigo, cantidad: fila.cantidad, monto: fila.monto });
  }
  // Orden estable y predecible: el del catálogo de códigos de @alfa/shared.
  porTipo.sort(
    (a, b) => CODIGOS_TIPO_ANTICIPO.indexOf(a.codigo) - CODIGOS_TIPO_ANTICIPO.indexOf(b.codigo),
  );

  return { porEstado, porTipo };
}

/**
 * Dashboard y reportes. El dashboard (RF-REP-01) es del MVP; los reportes por total, tipo,
 * empleado, área y periodo, exportables (RF-REP-02), son de la iteración 2 y responden 501.
 */
export function crearRutasReportes(deps: Dependencias): Router {
  const r = Router();
  const lectores = requerirRol('ADMIN_RRHH', 'FINANZAS');

  r.get('/dashboard', lectores, async (req, res) => {
    // RN-13: la empresa sale solo del token. Ningún parámetro de la URL o del cuerpo la cambia.
    res.json(await armarDashboard(deps, empresaDelUsuario(req.usuario!)));
  });

  r.get('/anticipos', lectores, pendiente);
  return r;
}
