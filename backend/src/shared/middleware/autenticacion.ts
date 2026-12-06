// Capa de seguridad compartida: JWT, control de acceso por rol y aislamiento por empresa (RN-13).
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

// Agrega `req.usuario` al tipo Request de Express para poder leerlo en las rutas.
declare module 'express-serve-static-core' {
  interface Request {
    usuario?: UsuarioAutenticado;
  }
}

/**
 * Emite el JWT de sesión. El id del usuario va en `sub`; rol, empresa y empleado van en el cuerpo.
 * @param minutos vigencia del token (RNF-01: máximo 60).
 */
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
    // Solo se acepta el esquema "Bearer <token>".
    const encabezado = req.headers.authorization;
    if (!encabezado?.startsWith('Bearer ')) {
      next(noAutenticado());
      return;
    }
    let usuario: UsuarioAutenticado;
    try {
      // `verify` comprueba la firma y la expiración; lanza si alguna falla.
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
    // Sin verificador (pruebas unitarias) basta con la firma; con él se consulta si el usuario sigue activo.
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
    // Autorización: solo pasan los usuarios cuyo rol está en la lista; si no, 403.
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
