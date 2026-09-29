import type { Rol, Usuario } from '@alfa/shared';

/** Columnas de `usuario` que se pueden devolver (nunca hash_clave). */
export const COLUMNAS_USUARIO = 'u.id, u.empresa_id, u.empleado_id, u.email, u.rol, u.activo';

export interface FilaUsuario {
  id: string;
  empresa_id: string | null;
  empleado_id: string | null;
  email: string;
  rol: Rol;
  activo: boolean;
}

export const aUsuario = (f: FilaUsuario): Usuario => ({
  id: f.id,
  empresaId: f.empresa_id,
  empleadoId: f.empleado_id,
  email: f.email,
  rol: f.rol,
  activo: f.activo,
});
