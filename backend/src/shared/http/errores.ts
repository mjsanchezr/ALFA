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

export const noAutenticado = (mensaje = 'Autenticación requerida') =>
  new ErrorHttp(401, 'NO_AUTENTICADO', mensaje);

export const accesoDenegado = (mensaje = 'Acceso denegado') =>
  new ErrorHttp(403, 'ACCESO_DENEGADO', mensaje);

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

export const rutaNoEncontrada: RequestHandler = (req, _res, next) => {
  next(noEncontrado(`No existe la ruta ${req.method} ${req.originalUrl}`));
};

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
  if (process.env.NODE_ENV !== 'test') console.error(err);
  const cuerpo: ErrorApi = { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' };
  res.status(500).json(cuerpo);
};
