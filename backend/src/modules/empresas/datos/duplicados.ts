// Capa de datos: traduce errores de unicidad de PostgreSQL a respuestas 409 comprensibles.
// Diagramas: componentes (33), empresas/datos (src > modules > empresas); clases (21), caja
//   «utility» duplicados.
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
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:226 (registrar)
 *   Antes:   backend/src/modules/empresas/servicios/servicio-usuarios.ts:151 (crear)
 * Diagramas: clases (21), caja «utility» duplicados, fila «Funciones de apoyo», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/datos (src > modules > empresas).
 */
export function traducirDuplicado(err: unknown): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    const mensaje = MENSAJES_DUPLICADO[pgErr.constraint ?? ''] ?? 'El registro ya existe';
    throw new ErrorHttp(409, 'DUPLICADO', mensaje);
  }
  throw err;
}
