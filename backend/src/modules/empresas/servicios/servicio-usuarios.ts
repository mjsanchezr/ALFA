import type { Paginado, Rol, Usuario } from '@alfa/shared';
import { ErrorHttp, noEncontrado } from '../../../shared/http/errores';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import { hashInutilizable } from '../dominio/claves';
import { enTransaccion, type Consultor } from '../../../shared/db/transaccion';
import type { ContextoEmpresas } from '../contexto';
import { traducirDuplicado } from '../datos/duplicados';
import { aUsuario, COLUMNAS_USUARIO, type FilaUsuario } from '../datos/filas';
import { ServicioAutenticacion } from './servicio-autenticacion';

/** Roles que se asignan dentro de una empresa (el de la plataforma no pertenece a ninguna). */
export type RolDeEmpresa = Exclude<Rol, 'ADMIN_PLATAFORMA'>;

export interface UsuarioNuevo {
  email: string;
  rol: RolDeEmpresa;
  empleadoId?: string;
}

export interface UsuarioCambios {
  rol?: RolDeEmpresa;
  activo?: boolean;
}

const reglaDeNegocio = (codigo: string, mensaje: string) => new ErrorHttp(400, codigo, mensaje);

/** Usuarios y roles de una empresa (RF-EMR-03). Siempre filtrado por empresa (RN-13). */
export class ServicioUsuarios {
  private readonly auth: ServicioAutenticacion;

  constructor(private readonly ctx: ContextoEmpresas) {
    this.auth = new ServicioAutenticacion(ctx);
  }

  private async verificarEmpresaActiva(empresaId: string, db: Consultor): Promise<void> {
    const { rows } = await db.query<{ activa: boolean }>(
      `SELECT activa FROM empresa WHERE id = $1`,
      [empresaId],
    );
    if (!rows[0]) throw noEncontrado('Empresa no encontrada');
    if (!rows[0].activa) {
      throw reglaDeNegocio('EMPRESA_INACTIVA', 'La empresa está desactivada');
    }
  }

  async listar(
    empresaId: string,
    p: Paginacion & { offset: number },
    rol?: Rol,
  ): Promise<Paginado<Usuario>> {
    const params: unknown[] = [empresaId, p.tamanoPagina, p.offset];
    if (rol) params.push(rol);
    const { rows } = await this.ctx.db.query<FilaUsuario & { total: string }>(
      `SELECT ${COLUMNAS_USUARIO}, count(*) OVER () AS total
         FROM usuario u
        WHERE u.empresa_id = $1 ${rol ? 'AND u.rol = $4' : ''}
        ORDER BY u.email
        LIMIT $2 OFFSET $3`,
      params,
    );
    return paginar(rows.map(aUsuario), Number(rows[0]?.total ?? 0), p);
  }

  /** Crea la cuenta; la persona recibe un correo para definir su clave. */
  async crear(empresaId: string, datos: UsuarioNuevo, actor: UsuarioAutenticado): Promise<Usuario> {
    if (datos.rol === 'EMPLEADO' && !datos.empleadoId) {
      throw reglaDeNegocio(
        'EMPLEADO_REQUERIDO',
        'Un usuario con rol Empleado debe estar vinculado a un empleado',
      );
    }
    if (datos.empleadoId) {
      // CU-03 es dueño de los empleados: se consulta por su contrato (RN-13: de la misma empresa).
      const empleado = await this.ctx.deps.empleados.obtenerEmpleado(empresaId, datos.empleadoId);
      if (!empleado) {
        throw reglaDeNegocio('EMPLEADO_INVALIDO', 'El empleado no existe en esta empresa');
      }
    }

    const hash = await hashInutilizable();
    const usuario = await enTransaccion(this.ctx.db, async (c) => {
      await this.verificarEmpresaActiva(empresaId, c);
      const { rows } = await c
        .query<FilaUsuario>(
          `INSERT INTO usuario AS u (empresa_id, empleado_id, email, hash_clave, rol)
           VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNAS_USUARIO}`,
          [empresaId, datos.empleadoId ?? null, datos.email, hash, datos.rol],
        )
        .catch(traducirDuplicado);
      const usuario = aUsuario(rows[0]);
      await registrarAuditoria(c, {
        empresaId,
        usuarioId: actor.id,
        accion: 'USUARIO_CREADO',
        entidad: 'usuario',
        entidadId: usuario.id,
        detalle: { email: usuario.email, rol: usuario.rol, empleadoId: usuario.empleadoId },
      });
      return usuario;
    });

    this.auth.enviarEnlaceCuentaNueva(usuario.id, usuario.email, hash);
    return usuario;
  }

  /**
   * Cambia el rol o el estado. Un usuario desactivado ya no puede iniciar sesión.
   * La empresa nunca queda sin un Administrador de RRHH activo.
   */
  async modificar(
    empresaId: string,
    usuarioId: string,
    cambios: UsuarioCambios,
    actor: UsuarioAutenticado,
  ): Promise<Usuario> {
    return enTransaccion(this.ctx.db, async (c) => {
      const { rows } = await c.query<FilaUsuario>(
        `SELECT ${COLUMNAS_USUARIO} FROM usuario u
          WHERE u.id = $1 AND u.empresa_id = $2 FOR UPDATE`,
        [usuarioId, empresaId],
      );
      if (!rows[0]) throw noEncontrado('Usuario no encontrado');
      const antes = aUsuario(rows[0]);
      const despues = { ...antes, ...cambios };

      if (despues.rol === 'EMPLEADO' && !despues.empleadoId) {
        throw reglaDeNegocio(
          'EMPLEADO_REQUERIDO',
          'Solo un usuario vinculado a un empleado puede tener el rol Empleado',
        );
      }
      const dejaDeSerAdmin =
        antes.rol === 'ADMIN_RRHH' &&
        antes.activo &&
        (despues.rol !== 'ADMIN_RRHH' || !despues.activo);
      if (dejaDeSerAdmin) {
        // Se bloquean los administradores activos para que dos cambios simultáneos no los quiten a todos.
        const otros = await c.query(
          `SELECT id FROM usuario
            WHERE empresa_id = $1 AND rol = 'ADMIN_RRHH' AND activo AND id <> $2
            FOR UPDATE`,
          [empresaId, usuarioId],
        );
        if (otros.rowCount === 0) {
          throw new ErrorHttp(
            409,
            'ULTIMO_ADMIN_RRHH',
            'La empresa debe conservar al menos un Administrador de RRHH activo',
          );
        }
      }

      const actualizado = await c.query<FilaUsuario>(
        `UPDATE usuario AS u SET rol = $3, activo = $4
          WHERE u.id = $1 AND u.empresa_id = $2 RETURNING ${COLUMNAS_USUARIO}`,
        [usuarioId, empresaId, despues.rol, despues.activo],
      );
      const resultado = aUsuario(actualizado.rows[0]);
      await registrarAuditoria(c, {
        empresaId,
        usuarioId: actor.id,
        accion: resultado.activo ? 'USUARIO_MODIFICADO' : 'USUARIO_DESACTIVADO',
        entidad: 'usuario',
        entidadId: usuarioId,
        detalle: {
          antes: { rol: antes.rol, activo: antes.activo },
          despues: { rol: resultado.rol, activo: resultado.activo },
        },
      });
      return resultado;
    });
  }
}
