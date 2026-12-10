// Capa de seguridad compartida: JWT, control de acceso por rol y aislamiento por empresa (RN-13).
// Diagramas: componentes (33), shared/middleware (src > shared); clases (21), cajas
//   UsuarioAutenticado, «utility» autenticacion, «type» VerificarActivo.
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ROLES, type Rol } from '@alfa/shared';
import { accesoDenegado, noAutenticado } from '../http/errores';

/**
 * Datos del usuario autenticado que viajan en el JWT.
 *
 * Diagramas: clases (21), caja UsuarioAutenticado, fila «Datos de entrada y salida (DTO)», columna
 *   «Común a todos los módulos».
 */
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
 *
 * Secuencia: [ACC-01.10] recorrido «Iniciar sesión» (POST /api/auth/login), paso 10 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-01.09 backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
 *   Después: la respuesta vuelve a ACC-01.01 frontend/src/modules/empresas/paginas/Ingresar.tsx:64 (enviar)
 * Diagramas: clases (21), caja «utility» autenticacion, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export function firmarToken(usuario: UsuarioAutenticado, secreto: string, minutos: number): string {
  return jwt.sign(
    { rol: usuario.rol, empresaId: usuario.empresaId, empleadoId: usuario.empleadoId },
    secreto,
    { subject: usuario.id, expiresIn: minutos * 60 },
  );
}

/**
 * Comprueba que el usuario del token y su empresa sigan activos (revocación del JWT).
 *
 * Diagramas: clases (21), caja «type» VerificarActivo, fila «Alias de tipo», columna «Común a todos
 *   los módulos».
 */
export type VerificarActivo = (usuarioId: string) => Promise<boolean>;

/**
 * Verifica el JWT del encabezado Authorization: Bearer <token>.
 * Con `verificarActivo`, además rechaza los tokens de usuarios o empresas desactivados.
 *
 * Secuencia: paso común de 45 recorridos. Por ejemplo, [SOL-01.04] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 4 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.03 frontend/src/shared/api/cliente.ts:97 (api), por HTTP
 *   Después: SOL-01.05 backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:179 (ruta POST /api/solicitudes)
 *   Es el paso [SOL-01.04] [SOL-02.04] [SOL-03.04] [SOL-04.04] [SOL-05.04] [SOL-06.04] [SOL-07.04]
 *     [SOL-08.03] [SOL-09.04] [SOL-10.04] [SOL-11.04] [SOL-12.04] [SOL-13.04] [SOL-14.04]
 *     [NOT-01.04] [NOT-02.04] [NOT-03.04] [NOT-04.04] [NOT-05.04] [NOT-06.04] [NOT-07.04]
 *     [NOT-08.04] [EMP-01.04] [EMP-02.01] [EMP-03.04] [EMP-04.04] [EMP-05.04] [EMP-06.04]
 *     [EMP-07.04] [EMR-01.04] [EMR-02.04] [EMR-03.04] [EMR-04.04] [EMR-05.01] [EMR-06.04]
 *     [EMR-07.04] [EMR-08.01] [EMR-09.04] [USU-01.04] [USU-02.04] [USU-03.04] [USU-04.01]
 *     [USU-05.01] [ACC-02.04] [ACC-03.04]. Para seguir otro recorrido, busca su código con el
 *     número siguiente.
 * Diagramas: clases (21), caja «utility» autenticacion, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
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

/**
 * Control de acceso por rol. Úsalo después de `autenticar`.
 *
 * Secuencia: paso común de 39 recorridos. Por ejemplo, [SOL-01.06] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 6 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
 *     mensaje 17; 05, mensaje 7.
 *   Antes:   SOL-01.05 backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:179 (ruta POST /api/solicitudes)
 *   Después: SOL-01.07 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:702 (crear)
 *   Es el paso [SOL-01.06] [SOL-02.06] [SOL-03.06] [SOL-04.06] [SOL-05.06] [SOL-06.06] [SOL-07.06]
 *     [SOL-08.05] [SOL-09.06] [SOL-10.06] [SOL-11.06] [SOL-12.06] [SOL-13.06] [SOL-14.06]
 *     [NOT-01.06] [NOT-02.06] [NOT-07.06] [NOT-08.06] [EMP-01.06] [EMP-02.03] [EMP-03.06]
 *     [EMP-04.06] [EMP-05.06] [EMP-06.06] [EMP-07.06] [EMR-01.06] [EMR-02.06] [EMR-03.06]
 *     [EMR-05.03] [EMR-06.06] [EMR-07.06] [EMR-08.03] [EMR-09.06] [USU-01.06] [USU-02.06]
 *     [USU-03.06] [USU-04.03] [USU-05.03] [ACC-03.06]. Para seguir otro recorrido, busca su código
 *     con el número siguiente.
 * Diagramas: clases (21), caja «utility» autenticacion, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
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
 *
 * Secuencia: paso común de 8 recorridos. Por ejemplo, [EMR-03.10] «Ver la ficha de la empresa» (GET
 *   /api/empresas/:id), paso 10 de 12.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-03.09 backend/src/shared/http/ids.ts:29 (esUuid)
 *   Después: EMR-03.11 backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203 (obtener)
 *   Es el paso [EMR-03.10] [EMR-04.09] [EMR-05.07] [EMR-07.10] [USU-01.10] [USU-02.10] [USU-03.10]
 *     [USU-04.07]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» autenticacion, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export function verificarMismaEmpresa(usuario: UsuarioAutenticado, empresaId: string): void {
  if (usuario.rol === 'ADMIN_PLATAFORMA') return;
  if (usuario.empresaId !== empresaId) throw accesoDenegado();
}

/**
 * Empresa con la que se deben filtrar las consultas del usuario autenticado.
 *
 * Secuencia: paso común de 11 recorridos. Por ejemplo, [NOT-01.08] «Enviar la notificación al
 *   personal» (POST /api/comunicados), paso 8 de 13.
 *   Historia Crear notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-01.07 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:132 (crear)
 *   Después: NOT-01.09 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 *   Es el paso [NOT-01.08] [NOT-02.09] [NOT-05.09] [NOT-07.10] [NOT-08.10] [EMP-01.08] [EMP-03.09]
 *     [EMP-04.11] [EMP-05.09] [EMP-06.10] [EMP-07.10]. Para seguir otro recorrido, busca su código
 *     con el número siguiente.
 * Diagramas: clases (21), caja «utility» autenticacion, fila «Controladores», columna «Común a
 *   todos los módulos»; componentes (33), shared/middleware (src > shared).
 */
export function empresaDelUsuario(usuario: UsuarioAutenticado): string {
  if (!usuario.empresaId) throw accesoDenegado('El usuario no pertenece a una empresa');
  return usuario.empresaId;
}
