import type { Empleado, Paginado } from '@alfa/shared';
import { noEncontrado } from '../../shared/http/errores';
import { paginar, type Paginacion } from '../../shared/http/paginacion';
import { traducirDuplicado, type ContextoEmpleados } from './contexto';
import { aEmpleado, COLUMNAS_EMPLEADO, type FilaEmpleado } from './filas';

export interface EmpleadoNuevo {
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegral: string;
  fechaIngreso: string;
}

export type EmpleadoCambios = Partial<
  Pick<Empleado, 'nombre' | 'area' | 'cargo' | 'salarioIntegral' | 'fechaIngreso'>
>;

/** Filtros del listado (RF-EML-01): búsqueda por cédula o nombre y filtro por área. */
export interface FiltrosEmpleados {
  buscar?: string;
  area?: string;
  activo?: boolean;
}

/**
 * Registro, modificación, desactivación y consulta de empleados (UC-03.1, RF-EML-01 a RF-EML-04).
 * Todas las operaciones se filtran por la empresa del usuario (RN-13): el `empresaId`
 * lo fija la ruta a partir del token, nunca el cliente.
 */
export class ServicioGestionEmpleados {
  constructor(private readonly ctx: ContextoEmpleados) {}

  async listar(
    empresaId: string,
    p: Paginacion & { offset: number },
    filtros: FiltrosEmpleados = {},
  ): Promise<Paginado<Empleado>> {
    const condiciones = ['empresa_id = $1'];
    const params: unknown[] = [empresaId];

    if (filtros.buscar) {
      params.push(`%${filtros.buscar}%`);
      condiciones.push(`(cedula ILIKE $${params.length} OR nombre ILIKE $${params.length})`);
    }
    if (filtros.area) {
      params.push(filtros.area);
      condiciones.push(`area = $${params.length}`);
    }
    if (filtros.activo !== undefined) {
      params.push(filtros.activo);
      condiciones.push(`activo = $${params.length}`);
    }

    params.push(p.tamanoPagina);
    const limite = params.length;
    params.push(p.offset);
    const desfase = params.length;

    const { rows } = await this.ctx.db.query<FilaEmpleado & { total: string }>(
      `SELECT ${COLUMNAS_EMPLEADO}, count(*) OVER () AS total
         FROM empleado
        WHERE ${condiciones.join(' AND ')}
        ORDER BY nombre, id
        LIMIT $${limite} OFFSET $${desfase}`,
      params,
    );
    return paginar(rows.map(aEmpleado), Number(rows[0]?.total ?? 0), p);
  }

  async obtener(empresaId: string, empleadoId: string): Promise<Empleado> {
    const { rows } = await this.ctx.db.query<FilaEmpleado>(
      `SELECT ${COLUMNAS_EMPLEADO} FROM empleado WHERE id = $1 AND empresa_id = $2`,
      [empleadoId, empresaId],
    );
    if (!rows[0]) throw noEncontrado('Empleado no encontrado');
    return aEmpleado(rows[0]);
  }

  /** Registra un empleado. Cédula repetida en la misma empresa → 409 (UNIQUE empresa_id, cedula). */
  async registrar(empresaId: string, datos: EmpleadoNuevo): Promise<Empleado> {
    const { rows } = await this.ctx.db
      .query<FilaEmpleado>(
        `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
         VALUES ($1, $2, $3, $4, $5, $6, $7::date)
         RETURNING ${COLUMNAS_EMPLEADO}`,
        [
          empresaId,
          datos.cedula,
          datos.nombre,
          datos.area,
          datos.cargo,
          datos.salarioIntegral,
          datos.fechaIngreso,
        ],
      )
      .catch(traducirDuplicado);
    return aEmpleado(rows[0]);
  }

  /** Modifica los datos editables. La cédula no cambia (es la identidad del empleado en la empresa). */
  async modificar(
    empresaId: string,
    empleadoId: string,
    cambios: EmpleadoCambios,
  ): Promise<Empleado> {
    const { rows } = await this.ctx.db.query<FilaEmpleado>(
      `UPDATE empleado SET
         nombre = COALESCE($3, nombre),
         area = COALESCE($4, area),
         cargo = COALESCE($5, cargo),
         salario_integral = COALESCE($6, salario_integral),
         fecha_ingreso = COALESCE($7::date, fecha_ingreso)
       WHERE id = $1 AND empresa_id = $2
       RETURNING ${COLUMNAS_EMPLEADO}`,
      [
        empleadoId,
        empresaId,
        cambios.nombre ?? null,
        cambios.area ?? null,
        cambios.cargo ?? null,
        cambios.salarioIntegral ?? null,
        cambios.fechaIngreso ?? null,
      ],
    );
    if (!rows[0]) throw noEncontrado('Empleado no encontrado');
    return aEmpleado(rows[0]);
  }

  /** Eliminar = desactivar (RN-14): se conserva el empleado y su historial. */
  async desactivar(empresaId: string, empleadoId: string): Promise<void> {
    const { rowCount } = await this.ctx.db.query(
      `UPDATE empleado SET activo = FALSE WHERE id = $1 AND empresa_id = $2`,
      [empleadoId, empresaId],
    );
    if (!rowCount) throw noEncontrado('Empleado no encontrado');
  }
}
