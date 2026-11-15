import type { CodigoTipoAnticipo, EstadoSolicitud, Monto, Rol } from '@alfa/shared';
import { api } from '../../shared/api/cliente';

/** Llamadas de CU-04 Reportes. Responsable: José Berroterán. */

/** Una fila del dashboard por estado de la solicitud. */
export interface FilaPorEstado {
  estado: EstadoSolicitud;
  cantidad: number;
  monto: Monto;
}

/** Una fila del dashboard por tipo de anticipo. */
export interface FilaPorTipo {
  codigo: CodigoTipoAnticipo;
  cantidad: number;
  monto: Monto;
}

/** Respuesta de `GET /reportes/dashboard`: el esquema `Dashboard` de docs/api/openapi.yaml. */
export interface Dashboard {
  porEstado: FilaPorEstado[];
  porTipo: FilaPorTipo[];
}

/** Roles que ven el dashboard (matriz de impacto): los mismos que acepta la API. */
const ROLES_DASHBOARD: readonly Rol[] = ['ADMIN_RRHH', 'FINANZAS'];

export const puedeVerDashboard = (rol: Rol) => ROLES_DASHBOARD.includes(rol);

/** La empresa sale del token: no se envía ningún `empresaId` (RN-13). */
export const obtenerDashboard = () => api<Dashboard>('/reportes/dashboard');
