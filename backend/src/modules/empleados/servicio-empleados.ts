import type { Empleado, Paginado } from '@alfa/shared';
import { noEncontrado } from '../../shared/http/errores';
import { paginar, type Paginacion } from '../../shared/http/paginacion';
import { empresaDelUsuario, type UsuarioAutenticado } from '../../shared/middleware/autenticacion';
import { cargarEmpleadoAutorizado } from './acceso';
import type { ContextoEmpleados } from './contexto';
import { escaparComodines } from './esquemas';
import { aEmpleado, COLUMNAS_EMPLEADO, type FilaEmpleado } from './filas';

/** Filtros del listado (RF-EML-01): búsqueda por cédula o nombre, área exacta y estado. */
export interface FiltrosEmpleados {
  buscar?: string;
  area?: string;
  activo?: boolean;
}

/**
 * Registro, modificación, desactivación y consulta de empleados (UC-03.1, RF-EML-01 a RF-EML-04).
 * Cada operación recibe al usuario autenticado: la empresa sale siempre de su token
 * (`empresaDelUsuario`), nunca de la URL ni del cuerpo de la petición (RN-13).
 */
export class ServicioGestionEmpleados {
  constructor(private readonly ctx: ContextoEmpleados) {}

  /** Empleados de la empresa del usuario, por nombre. Solo RRHH llega hasta aquí (ver las rutas). */
  async listar(
    usuario: UsuarioAutenticado,
    filtros: FiltrosEmpleados,
    p: Paginacion & { offset: number },
  ): Promise<Paginado<Empleado>> {
    const condiciones = ['empresa_id = $1'];
    const params: unknown[] = [empresaDelUsuario(usuario)];
    if (filtros.buscar) {
      // Sin distinguir mayúsculas y con los comodines del usuario como texto literal.
      params.push(`%${escaparComodines(filtros.buscar)}%`);
      const i = params.length;
      condiciones.push(`(cedula ILIKE $${i} ESCAPE '\\' OR nombre ILIKE $${i} ESCAPE '\\')`);
    }
    if (filtros.area !== undefined) {
      params.push(filtros.area);
      condiciones.push(`area = $${params.length}`);
    }
    if (filtros.activo !== undefined) {
      params.push(filtros.activo);
      condiciones.push(`activo = $${params.length}`);
    }
    const donde = condiciones.join(' AND ');

    // El total se cuenta aparte: una página que se pasa del final igual informa cuántos hay.
    const [pagina, total] = await Promise.all([
      this.ctx.db.query<FilaEmpleado>(
        `SELECT ${COLUMNAS_EMPLEADO} FROM empleado
          WHERE ${donde}
          ORDER BY nombre, id
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, p.tamanoPagina, p.offset],
      ),
      this.ctx.db.query<{ total: string }>(
        `SELECT count(*) AS total FROM empleado WHERE ${donde}`,
        params,
      ),
    ]);
    return paginar(pagina.rows.map(aEmpleado), Number(total.rows[0].total), p);
  }

  /** RRHH consulta a cualquiera de su empresa; el empleado, solo a sí mismo (RF-EML-04). */
  async obtener(usuario: UsuarioAutenticado, empleadoId: string): Promise<Empleado> {
    const empleado = await cargarEmpleadoAutorizado(this.ctx.db, usuario, empleadoId);
    const { rows } = await this.ctx.db.query<FilaEmpleado>(
      `SELECT ${COLUMNAS_EMPLEADO} FROM empleado WHERE id = $1 AND empresa_id = $2`,
      [empleado.id, empresaDelUsuario(usuario)],
    );
    if (!rows[0]) throw noEncontrado('Empleado no encontrado');
    return aEmpleado(rows[0]);
  }
}
