import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ROLES, type Rol } from '@alfa/shared';
import { accesoDenegado, noAutenticado } from '../http/errores';

/** Datos del usuario autenticado que viajan en el JWT. */
export interface UsuarioAutenticado {
  id: string;
  rol: Rol;
  /** null solo para ADMIN_PLATAFORMA. */
  empresaId: string | null;
  empleadoId: string | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    usuario?: UsuarioAutenticado;
  }
}

export function firmarToken(usuario: UsuarioAutenticado, secreto: string, minutos: number): string {
  return jwt.sign(
    { rol: usuario.rol, empresaId: usuario.empresaId, empleadoId: usuario.empleadoId },
    secreto,
    { subject: usuario.id, expiresIn: minutos * 60 },
  );
}

/** Comprueba que el usuario del token y su empresa sigan activos (revocación del JWT). */
export type VerificarActivo = (usuarioId: string) => Promise<boolean>;

/**
 * Verifica el JWT del encabezado Authorization: Bearer <token>.
 * Con `verificarActivo`, además rechaza los tokens de usuarios o empresas desactivados.
 */
export function autenticar(secreto: string, verificarActivo?: VerificarActivo): RequestHandler {
  return (req, _res, next) => {
    const encabezado = req.headers.authorization;
    if (!encabezado?.startsWith('Bearer ')) {
      next(noAutenticado());
      return;
    }
    let usuario: UsuarioAutenticado;
    try {
      const payload = jwt.verify(encabezado.slice(7), secreto);
      if (typeof payload === 'string' || !payload.sub || !ROLES.includes(payload.rol as Rol)) {
        next(noAutenticado('Token inválido'));
        return;
      }
      usuario = {
        id: payload.sub,
        rol: payload.rol as Rol,
        empresaId: (payload.empresaId as string | null) ?? null,
        empleadoId: (payload.empleadoId as string | null) ?? null,
      };
    } catch {
      next(noAutenticado('Token inválido o expirado'));
      return;
    }
    if (!verificarActivo) {
      req.usuario = usuario;
      next();
      return;
    }
    verificarActivo(usuario.id).then((activo) => {
      if (!activo) {
        next(noAutenticado('Token inválido o expirado'));
        return;
      }
      req.usuario = usuario;
      next();
    }, next);
  };
}

/** Control de acceso por rol. Úsalo después de `autenticar`. */
export function requerirRol(...roles: Rol[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.usuario) {
      next(noAutenticado());
      return;
    }
    if (!roles.includes(req.usuario.rol)) {
      next(accesoDenegado(`Esta acción requiere uno de estos roles: ${roles.join(', ')}`));
      return;
    }
    next();
  };
}

/**
 * RN-13: un usuario solo accede a los datos de su propia empresa.
 * Todo servicio que reciba un empresaId debe pasar por aquí o filtrar
 * la consulta con `empresaDelUsuario`.
 */
export function verificarMismaEmpresa(usuario: UsuarioAutenticado, empresaId: string): void {
  if (usuario.rol === 'ADMIN_PLATAFORMA') return;
  if (usuario.empresaId !== empresaId) throw accesoDenegado();
}

/** Empresa con la que se deben filtrar las consultas del usuario autenticado. */
export function empresaDelUsuario(usuario: UsuarioAutenticado): string {
  if (!usuario.empresaId) throw accesoDenegado('El usuario no pertenece a una empresa');
  return usuario.empresaId;
}
