import type { CodigoTipoAnticipo, EstadoSolicitud, Monto } from '@alfa/shared';
import { api } from './cliente';

/** Dashboard de CU-04 (RF-REP-01). Coincide con el esquema Dashboard de openapi.yaml. */
export interface Dashboard {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: Monto }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: Monto }[];
}

/** La empresa sale del token; no se envía empresaId (RN-13). */
export const obtenerDashboard = () => api<Dashboard>('/reportes/dashboard');
