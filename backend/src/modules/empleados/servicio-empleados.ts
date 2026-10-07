import type { Empleado, Paginado, TipoDeAnticipo } from '@alfa/shared';
import { enTransaccion } from '../../shared/db/transaccion';
import { ErrorHttp, noEncontrado } from '../../shared/http/errores';
import { paginar, type Paginacion } from '../../shared/http/paginacion';
import { empresaDelUsuario, type UsuarioAutenticado } from '../../shared/middleware/autenticacion';
import { cargarEmpleadoAutorizado } from './acceso';
import { hoyEnCaracas } from './calculo';
import type { ContextoEmpleados } from './contexto';
import { escaparComodines } from './esquemas';
import { aEmpleado, COLUMNAS_EMPLEADO, type FilaEmpleado } from './filas';
import { guardarSaldo, tieneSaldo } from './servicio';

/** Datos para registrar a un empleado (ya validados por `esquemas.ts`). */
export interface EmpleadoNuevo {
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegral: string;
  fechaIngreso: string;
}

/** Filtros del listado (RF-EML-01): búsqueda por cédula o nombre, área exacta y estado. */
export interface FiltrosEmpleados {
  buscar?: string;
  area?: string;
  activo?: boolean;
}

/** Restricción UNIQUE (empresa_id, cedula) de `empleado`. */
const RESTRICCION_CEDULA = 'empleado_empresa_id_cedula_key';
/** `numeric field overflow`: un número no cabe en su columna NUMERIC. */
const DESBORDE_NUMERICO = '22003';

/** Una cédula repetida en la misma empresa es un 409; cualquier otro error se relanza tal cual. */
function traducirCedulaDuplicada(err: unknown): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr?.code === '23505' && pgErr.constraint === RESTRICCION_CEDULA) {
    throw new ErrorHttp(409, 'DUPLICADO', 'Ya existe un empleado con esa cédula en la empresa');
  }
  throw err;
}

/**
 * La garantía crece con la antigüedad: un salario enorme con una fecha de ingreso muy antigua
 * puede no caber en `NUMERIC(14,2)`. Se responde como un dato inválido y no como un error interno.
 */
function traducirDesbordeDeSaldo(err: unknown): never {
  if ((err as { code?: string })?.code === DESBORDE_NUMERICO) {
    throw new ErrorHttp(400, 'VALIDACION', 'Datos de entrada inválidos', [
      {
        campo: 'salarioIntegral',
        mensaje:
          'El salario integral es demasiado alto para esa fecha de ingreso: la garantía acumulada no cabe en el sistema',
      },
    ]);
  }
  throw err;
}

/**
 * Registro, modificación, desactivación y consulta de empleados (UC-03.1, RF-EML-01 a RF-EML-04).
 * Cada operación recibe al usuario autenticado: la empresa sale siempre de su token
 * (`empresaDelUsuario`), nunca de la URL ni del cuerpo de la petición (RN-13).
 */
export class ServicioGestionEmpleados {
  constructor(
    private readonly ctx: ContextoEmpleados,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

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

  /**
   * Registra al empleado y calcula su saldo inicial (UC-03.1 y UC-03.3) en una sola transacción:
   * el empleado, el saldo de cada tipo activo de prestaciones y la auditoría quedan juntos o
   * no queda nada. Cédula repetida en la misma empresa → 409; en otra empresa sí se permite.
   */
  async registrar(usuario: UsuarioAutenticado, datos: EmpleadoNuevo): Promise<Empleado> {
    const empresaId = empresaDelUsuario(usuario);
    // Los tipos de CU-02 se consultan antes de abrir la transacción: no se retiene una
    // conexión de la base mientras otro módulo responde.
    const tipos = await this.tiposConSaldo(empresaId);
    const hoy = hoyEnCaracas(this.ahora());

    return enTransaccion(this.ctx.db, async (c) => {
      const { rows } = await c
        .query<FilaEmpleado>(
          `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNAS_EMPLEADO}`,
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
        .catch(traducirCedulaDuplicada);
      const empleado = aEmpleado(rows[0]);

      // Empleado nuevo: nada pagado ni comprometido todavía (los montos van en "0.00").
      for (const tipo of tipos) {
        await guardarSaldo(c, {
          empresaId,
          empleado,
          tipoId: tipo.id,
          topePorcentaje: tipo.topePorcentaje,
          hoy,
        });
      }

      // Antes del COMMIT: si la auditoría falla, se revierte el alta (RF-EMR-06).
      await this.ctx.deps.empresas.registrarAuditoria({
        empresaId,
        usuarioId: usuario.id,
        accion: 'EMPLEADO_REGISTRADO',
        entidad: 'empleado',
        entidadId: empleado.id,
        detalle: { tiposConSaldo: tipos.map((t) => t.id) },
      });
      return empleado;
    }).catch(traducirDesbordeDeSaldo);
  }

  /** Tipos de anticipo de la empresa que tienen saldo: los activos de prestaciones (RN-01 a RN-03). */
  private async tiposConSaldo(empresaId: string): Promise<TipoDeAnticipo[]> {
    const tipos = await this.ctx.deps.empresas.listarTiposAnticipo(empresaId);
    return tipos.filter((t) => t.activo && tieneSaldo(t));
  }
}
