import type { Pool } from 'pg';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import { ErrorHttp } from '../../shared/http/errores';

/** Lo que necesitan las rutas y servicios de CU-03 para funcionar. */
export interface ContextoEmpleados {
  db: Pool;
  env: Env;
  deps: Dependencias;
}

const MENSAJES_DUPLICADO: Record<string, string> = {
  empleado_empresa_id_cedula_key: 'Ya existe un empleado con esa cédula en la empresa',
};

/**
 * Convierte la violación de una restricción UNIQUE de PostgreSQL (23505) en un 409
 * con un mensaje comprensible. Cualquier otro error se relanza tal cual.
 */
export function traducirDuplicado(err: unknown): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    const mensaje = MENSAJES_DUPLICADO[pgErr.constraint ?? ''] ?? 'El registro ya existe';
    throw new ErrorHttp(409, 'DUPLICADO', mensaje);
  }
  throw err;
}
