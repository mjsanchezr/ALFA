import type { Pool } from 'pg';
import { accesoDenegado, noEncontrado } from '../../../shared/http/errores';
import { esUuid } from '../../../shared/http/ids';
import {
  empresaDelUsuario,
  type UsuarioAutenticado,
} from '../../../shared/middleware/autenticacion';

/** Lo mínimo que las rutas necesitan saber de un empleado ya autorizado. */
export interface EmpleadoAutorizado {
  id: string;
  empresa_id: string;
}

/**
 * Carga el empleado de la URL y comprueba que el usuario pueda verlo:
 * - id mal formado o empleado inexistente → 404;
 * - empleado de otra empresa → 403 (RN-13, caso "Aislamiento" de la sección 9.1);
 * - un EMPLEADO que pide a otro distinto de sí mismo → 403 (RF-EML-04).
 * La empresa se toma siempre del token del usuario, nunca de la URL.
 */
export async function cargarEmpleadoAutorizado(
  db: Pool,
  usuario: UsuarioAutenticado,
  empleadoId: string,
): Promise<EmpleadoAutorizado> {
  if (!esUuid(empleadoId)) throw noEncontrado('Empleado no encontrado');
  const { rows } = await db.query<EmpleadoAutorizado>(
    'SELECT id, empresa_id FROM empleado WHERE id = $1',
    [empleadoId],
  );
  const empleado = rows[0];
  if (!empleado) throw noEncontrado('Empleado no encontrado');
  if (empleado.empresa_id !== empresaDelUsuario(usuario)) throw accesoDenegado();
  if (usuario.rol === 'EMPLEADO' && usuario.empleadoId !== empleado.id) {
    throw accesoDenegado('Solo puedes consultar tus propios datos');
  }
  return empleado;
}
