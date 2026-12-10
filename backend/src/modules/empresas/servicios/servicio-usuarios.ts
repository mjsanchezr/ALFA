/**
 * Capa de servicios (reglas de negocio) de usuarios y roles de una empresa. Lo usan las rutas
 * `/empresas/:id/usuarios` (ADMIN_RRHH de su empresa o ADMIN_PLATAFORMA). Toda consulta filtra
 * por `empresaId` y cada cambio se audita dentro de su transacción.
 *
 * Diagramas: componentes (33), empresas/servicios (src > modules > empresas); clases (21), cajas
 *   «type» RolDeEmpresa, UsuarioNuevo, UsuarioCambios, «utility» servicio-usuarios, «control»
 *   ServicioUsuarios.
 */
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

/**
 * Roles que se asignan dentro de una empresa (el de la plataforma no pertenece a ninguna).
 *
 * Diagramas: clases (21), caja «type» RolDeEmpresa, fila «Alias de tipo», columna «Empresas y
 *   seguridad (CU-02)».
 */
export type RolDeEmpresa = Exclude<Rol, 'ADMIN_PLATAFORMA'>;

/**
 * Datos para crear un usuario; `empleadoId` es obligatorio si el rol es EMPLEADO.
 *
 * Diagramas: clases (21), caja UsuarioNuevo, fila «Datos de entrada y salida (DTO)», columna
 *   «Empresas y seguridad (CU-02)».
 */
export interface UsuarioNuevo {
  email: string;
  rol: RolDeEmpresa;
  empleadoId?: string;
}

/**
 * Cambios posibles: el rol o el estado activo (desactivar impide iniciar sesión).
 *
 * Diagramas: clases (21), caja UsuarioCambios, fila «Datos de entrada y salida (DTO)», columna
 *   «Empresas y seguridad (CU-02)».
 */
export interface UsuarioCambios {
  rol?: RolDeEmpresa;
  activo?: boolean;
}

/**
 * Error 400 con un código propio para una regla de negocio incumplida.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/servicios/servicio-usuarios.ts:99 (verificarEmpresaActiva)
 *   Antes:   backend/src/modules/empresas/servicios/servicio-usuarios.ts:151 (crear)
 *   Antes:   backend/src/modules/empresas/servicios/servicio-usuarios.ts:209 (modificar)
 * Diagramas: clases (21), caja «utility» servicio-usuarios, fila «Funciones de apoyo», columna
 *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
 *   empresas).
 */
const reglaDeNegocio = (codigo: string, mensaje: string) => new ErrorHttp(400, codigo, mensaje);

/**
 * Usuarios y roles de una empresa (RF-EMR-03). Siempre filtrado por empresa (RN-13).
 *
 * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
 */
export class ServicioUsuarios {
  private readonly auth: ServicioAutenticacion;

  /**
   * Recibe el contexto del módulo y crea el servicio de autenticación, con el que envía el enlace
   * para definir la clave de cada cuenta nueva.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:272 (crearRutasEmpresas)
   * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
   *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
   */
  constructor(private readonly ctx: ContextoEmpresas) {
    this.auth = new ServicioAutenticacion(ctx);
  }

  /**
   * Comprueba que la empresa exista (404) y esté activa (400): no se crean usuarios en una empresa desactivada.
   *
   * Secuencia: [USU-02.17] recorrido «Crear un usuario de la empresa» (POST
   *   /api/empresas/:id/usuarios), paso 17 de 23.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-02.16 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   *   Después: USU-02.18 backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
   *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
   */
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

  /**
   * Lista paginada de usuarios de la empresa, con filtro opcional por rol (nunca de otra empresa, RN-13).
   *
   * Secuencia: [USU-01.12] recorrido «Listar los usuarios de la empresa» (GET
   *   /api/empresas/:id/usuarios), paso 12 de 14.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-01.11 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   *   Después: USU-01.13 backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
   *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
   */
  async listar(
    empresaId: string,
    p: Paginacion & { offset: number },
    rol?: Rol,
  ): Promise<Paginado<Usuario>> {
    // $1 empresa, $2 y $3 paginación; el rol, si viene, es $4. `count(*) OVER ()` da el total sin otra consulta.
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

  /**
   * Crea la cuenta; la persona recibe un correo para definir su clave.
   *
   * Secuencia: [USU-02.11] recorrido «Crear un usuario de la empresa» (POST
   *   /api/empresas/:id/usuarios), paso 11 de 23.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-02.10 backend/src/shared/middleware/autenticacion.ts:169 (verificarMismaEmpresa)
   *   Después: USU-02.12 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75 (obtenerEmpleado)
   * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
   *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
   */
  async crear(empresaId: string, datos: UsuarioNuevo, actor: UsuarioAutenticado): Promise<Usuario> {
    // Un usuario EMPLEADO debe estar vinculado a un empleado de la nómina.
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

    // Clave aleatoria desconocida: la persona define la suya con el enlace que recibe por correo.
    const hash = await hashInutilizable();
    const usuario = await enTransaccion(this.ctx.db, async (c) => {
      // Se verifica dentro de la transacción, antes de insertar.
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

    // El correo se envía solo después de confirmar la transacción.
    this.auth.enviarEnlaceCuentaNueva(usuario.id, usuario.email, hash);
    return usuario;
  }

  /**
   * Cambia el rol o el estado. Un usuario desactivado ya no puede iniciar sesión.
   * La empresa nunca queda sin un Administrador de RRHH activo.
   *
   * Secuencia: [USU-03.11] recorrido «Cambiar el rol o el estado de un usuario» (PUT
   *   /api/empresas/:id/usuarios/:usuarioId), paso 11 de 14.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-03.10 backend/src/shared/middleware/autenticacion.ts:169 (verificarMismaEmpresa)
   *   Después: USU-03.12 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   *   También es [USU-04.08] «Desactivar a un usuario».
   * Diagramas: clases (21), caja «control» ServicioUsuarios, fila «Servicios», columna «Empresas y
   *   seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules > empresas).
   */
  async modificar(
    empresaId: string,
    usuarioId: string,
    cambios: UsuarioCambios,
    actor: UsuarioAutenticado,
  ): Promise<Usuario> {
    return enTransaccion(this.ctx.db, async (c) => {
      // Se bloquea la fila del usuario (FOR UPDATE) y se filtra por empresa: no se pueden tocar usuarios de otra empresa.
      const { rows } = await c.query<FilaUsuario>(
        `SELECT ${COLUMNAS_USUARIO} FROM usuario u
          WHERE u.id = $1 AND u.empresa_id = $2 FOR UPDATE`,
        [usuarioId, empresaId],
      );
      if (!rows[0]) throw noEncontrado('Usuario no encontrado');
      const antes = aUsuario(rows[0]);
      // Estado resultante si se aplicaran los cambios; las reglas siguientes se validan sobre él.
      const despues = { ...antes, ...cambios };

      if (despues.rol === 'EMPLEADO' && !despues.empleadoId) {
        throw reglaDeNegocio(
          'EMPLEADO_REQUERIDO',
          'Solo un usuario vinculado a un empleado puede tener el rol Empleado',
        );
      }
      // Se detecta si este cambio le quita a un Administrador de RRHH activo su rol o su acceso.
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
        // Sin otro administrador activo, el cambio dejaría la empresa sin quien la gestione: 409.
        if (otros.rowCount === 0) {
          throw new ErrorHttp(
            409,
            'ULTIMO_ADMIN_RRHH',
            'La empresa debe conservar al menos un Administrador de RRHH activo',
          );
        }
      }

      // Se guardan juntos rol y estado con el valor ya resuelto (el existente si no cambió).
      const actualizado = await c.query<FilaUsuario>(
        `UPDATE usuario AS u SET rol = $3, activo = $4
          WHERE u.id = $1 AND u.empresa_id = $2 RETURNING ${COLUMNAS_USUARIO}`,
        [usuarioId, empresaId, despues.rol, despues.activo],
      );
      // La acción de auditoría distingue desactivar de otros cambios.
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
