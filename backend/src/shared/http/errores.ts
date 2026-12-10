// Capa HTTP compartida: errores de negocio con código HTTP y el manejador central que los convierte en respuestas.
// Diagramas: componentes (33), shared/http (src > shared); clases (21), cajas ErrorHttp, «utility»
//   errores.
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ErrorApi } from '@alfa/shared';

/**
 * Error de negocio con código HTTP. Lánzalo desde servicios y rutas.
 *
 * Diagramas: clases (21), caja ErrorHttp, fila «Servicios», columna «Común a todos los módulos»;
 *   componentes (33), shared/http (src > shared).
 */
export class ErrorHttp extends Error {
  /**
   * Crea el error con el código de estado HTTP, un código de error, el mensaje y, si hace falta,
   * detalles adicionales.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/shared/http/errores.ts:47 (noAutenticado)
   *   Antes:   backend/src/shared/http/errores.ts:60 (accesoDenegado)
   *   Antes:   backend/src/shared/http/errores.ts:73 (noEncontrado) y 19 más
   * Diagramas: clases (21), caja ErrorHttp, fila «Servicios», columna «Común a todos los módulos»;
   *   componentes (33), shared/http (src > shared).
   */
  constructor(
    public readonly estado: number,
    public readonly codigo: string,
    mensaje: string,
    public readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorHttp';
  }
}

/**
 * 401: falta el token o no es válido.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
 *   Antes:   backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 *   Antes:   backend/src/modules/empresas/servicios/servicio-autenticacion.ts:113 (iniciarSesion) y 1 más
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const noAutenticado = (mensaje = 'Autenticación requerida') =>
  new ErrorHttp(401, 'NO_AUTENTICADO', mensaje);

/**
 * 403: el usuario está autenticado pero su rol o empresa no le permiten la acción.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 *   Antes:   backend/src/shared/middleware/autenticacion.ts:169 (verificarMismaEmpresa)
 *   Antes:   backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario) y 4 más
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const accesoDenegado = (mensaje = 'Acceso denegado') =>
  new ErrorHttp(403, 'ACCESO_DENEGADO', mensaje);

/**
 * 404: el recurso no existe (o no es visible para este usuario).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/http/errores.ts:106 (rutaNoEncontrada)
 *   Antes:   backend/src/shared/http/ids.ts:48 (idDeRuta)
 *   Antes:   backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247 (cargarEmpleadoAutorizado) y 12 más
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const noEncontrado = (mensaje = 'Recurso no encontrado') =>
  new ErrorHttp(404, 'NO_ENCONTRADO', mensaje);

/**
 * Respuesta para endpoints del contrato que aún no se implementan.
 * Mientras tanto, el frontend y los demás módulos usan el mock (Prism / mocks.ts).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empleados/rutas/rutas-empleados.ts:24 (pendiente)
 *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:30 (pendiente)
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const noImplementado =
  (modulo: string): RequestHandler =>
  (req, _res, next) => {
    next(
      new ErrorHttp(
        501,
        'NO_IMPLEMENTADO',
        `${req.method} ${req.baseUrl}${req.path} pertenece a ${modulo} y aún no está implementado. Usa el mock en http://localhost:4010.`,
      ),
    );
  };

/**
 * Middleware final: cualquier ruta que ningún módulo atendió responde 404.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const rutaNoEncontrada: RequestHandler = (req, _res, next) => {
  next(noEncontrado(`No existe la ruta ${req.method} ${req.originalUrl}`));
};

/**
 * Manejador central de errores. Traduce cada tipo de error a la respuesta HTTP adecuada:
 * ErrorHttp conserva su estado, ZodError (entrada inválida) da 400 y todo lo demás da 500.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «utility» errores, fila «Funciones de apoyo», columna «Común a todos
 *   los módulos»; componentes (33), shared/http (src > shared).
 */
export const manejadorDeErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ErrorHttp) {
    const cuerpo: ErrorApi = { codigo: err.codigo, mensaje: err.message };
    if (err.detalles !== undefined) cuerpo.detalles = err.detalles;
    res.status(err.estado).json(cuerpo);
    return;
  }
  if (err instanceof ZodError) {
    const cuerpo: ErrorApi = {
      codigo: 'VALIDACION',
      mensaje: 'Datos de entrada inválidos',
      detalles: err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    };
    res.status(400).json(cuerpo);
    return;
  }
  // Error inesperado: se registra en el servidor pero no se filtra ningún detalle al cliente.
  if (process.env.NODE_ENV !== 'test') console.error(err);
  const cuerpo: ErrorApi = { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' };
  res.status(500).json(cuerpo);
};
