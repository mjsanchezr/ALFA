// Capa HTTP compartida: errores de negocio con código HTTP y el manejador central que los convierte en respuestas.
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ErrorApi } from '@alfa/shared';

/** Error de negocio con código HTTP. Lánzalo desde servicios y rutas. */
export class ErrorHttp extends Error {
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

/** 401: falta el token o no es válido. */
export const noAutenticado = (mensaje = 'Autenticación requerida') =>
  new ErrorHttp(401, 'NO_AUTENTICADO', mensaje);

/** 403: el usuario está autenticado pero su rol o empresa no le permiten la acción. */
export const accesoDenegado = (mensaje = 'Acceso denegado') =>
  new ErrorHttp(403, 'ACCESO_DENEGADO', mensaje);

/** 404: el recurso no existe (o no es visible para este usuario). */
export const noEncontrado = (mensaje = 'Recurso no encontrado') =>
  new ErrorHttp(404, 'NO_ENCONTRADO', mensaje);

/**
 * Respuesta para endpoints del contrato que aún no se implementan.
 * Mientras tanto, el frontend y los demás módulos usan el mock (Prism / mocks.ts).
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

/** Middleware final: cualquier ruta que ningún módulo atendió responde 404. */
export const rutaNoEncontrada: RequestHandler = (req, _res, next) => {
  next(noEncontrado(`No existe la ruta ${req.method} ${req.originalUrl}`));
};

/**
 * Manejador central de errores. Traduce cada tipo de error a la respuesta HTTP adecuada:
 * ErrorHttp conserva su estado, ZodError (entrada inválida) da 400 y todo lo demás da 500.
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
