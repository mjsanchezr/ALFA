import type { Empresa, Paginado, PerfilEmpresa, TipoDeAnticipo, Usuario } from '@alfa/shared';
import { api } from '../../shared/api/cliente';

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

/** Historia «Modificar empresa»: solo el administrador de la plataforma. */
export interface CambiosEmpresa {
  nombre?: string;
  perfil?: PerfilEmpresa;
  moneda?: string;
}

export const modificarEmpresa = (id: string, cambios: CambiosEmpresa) =>
  api<Empresa>(`/empresas/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

export const listarTipos = (empresaId: string) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`);

export const configurarTipos = (empresaId: string, tipos: TipoConfig[]) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`, {
    method: 'PUT',
    body: JSON.stringify(tipos),
  });

export type RolDeEmpresa = 'EMPLEADO' | 'ADMIN_RRHH' | 'TESORERIA' | 'FINANZAS';

export interface UsuarioNuevo {
  email: string;
  rol: RolDeEmpresa;
  empleadoId?: string;
}

export const listarUsuarios = (empresaId: string, pagina = 1) =>
  api<Paginado<Usuario>>(`/empresas/${empresaId}/usuarios?pagina=${pagina}&tamanoPagina=50`);

export const crearUsuario = (empresaId: string, datos: UsuarioNuevo) =>
  api<Usuario>(`/empresas/${empresaId}/usuarios`, { method: 'POST', body: JSON.stringify(datos) });

export const modificarUsuario = (
  empresaId: string,
  usuarioId: string,
  cambios: { rol?: RolDeEmpresa; activo?: boolean },
) =>
  api<Usuario>(`/empresas/${empresaId}/usuarios/${usuarioId}`, {
    method: 'PUT',
    body: JSON.stringify(cambios),
  });
