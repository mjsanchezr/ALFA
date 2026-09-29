import type { Empresa, Paginado, PerfilEmpresa, TipoDeAnticipo } from '@alfa/shared';
import { api } from './cliente';

/** Llamadas de CU-02 Empresas. Responsable: Marcel Garavito. */
export interface EmpresaNueva {
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  adminRrhh: { email: string };
}

export type TipoConfig = Pick<TipoDeAnticipo, 'codigo' | 'activo'> &
  Partial<Pick<TipoDeAnticipo, 'topeMonto' | 'soportesRequeridos'>>;

export const listarEmpresas = (pagina = 1) =>
  api<Paginado<Empresa>>(`/empresas?pagina=${pagina}&tamanoPagina=20`);

export const obtenerEmpresa = (id: string) => api<Empresa>(`/empresas/${id}`);

export const registrarEmpresa = (datos: EmpresaNueva) =>
  api<Empresa>('/empresas', { method: 'POST', body: JSON.stringify(datos) });

export const desactivarEmpresa = (id: string) => api<void>(`/empresas/${id}`, { method: 'DELETE' });

export const listarTipos = (empresaId: string) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`);

export const configurarTipos = (empresaId: string, tipos: TipoConfig[]) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`, {
    method: 'PUT',
    body: JSON.stringify(tipos),
  });
