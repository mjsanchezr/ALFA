// Capa de datos: traduce errores de unicidad de PostgreSQL a respuestas 409 comprensibles.
import { ErrorHttp } from '../../../shared/http/errores';

// Nombre de la restricción UNIQUE de la base -> mensaje para el usuario.
const MENSAJES_DUPLICADO: Record<string, string> = {
  empresa_rif_key: 'Ya existe una empresa con ese RIF',
  usuario_email_key: 'Ya existe un usuario con ese correo',
  usuario_empleado_id_key: 'El empleado ya tiene una cuenta de usuario',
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
