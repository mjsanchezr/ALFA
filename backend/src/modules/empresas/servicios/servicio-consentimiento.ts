// Capa de servicios de CU-02: perfil del usuario autenticado y consentimiento de datos (RF-EMR-05).
import { VERSION_POLITICA_DATOS, type Usuario } from '@alfa/shared';
import { ErrorHttp, noAutenticado } from '../../../shared/http/errores';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import type { ContextoEmpresas } from '../contexto';
import { aUsuario, COLUMNAS_USUARIO, type FilaUsuario } from '../datos/filas';
import { ServicioEmpresasPg } from './servicio-empresas-pg';

/** Usuario autenticado más si ya aceptó la política de datos vigente. */
export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

/** Usuario autenticado y consentimiento de datos (RF-EMR-05). */
export class ServicioConsentimiento {
  // Se reutiliza la consulta de consentimiento del contrato público de CU-02.
  private readonly contrato: ServicioEmpresasPg;

  constructor(private readonly ctx: ContextoEmpresas) {
    this.contrato = new ServicioEmpresasPg(ctx.db);
  }

  /**
   * El consentimiento solo se le exige al empleado (antes de su primera solicitud);
   * para los demás roles `consentimientoAceptado` es siempre true.
   */
  async yo(actor: UsuarioAutenticado): Promise<UsuarioActual> {
    // Se vuelve a consultar el usuario en la base: el JWT por sí solo no prueba que siga activo.
    const { rows } = await this.ctx.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
         LEFT JOIN empresa e ON e.id = u.empresa_id
        WHERE u.id = $1 AND u.activo AND e.activa IS NOT FALSE`,
      [actor.id],
    );
    // Un token de alguien desactivado (o que ya no existe) deja de servir aquí.
    if (!rows[0]) throw noAutenticado('La cuenta no está activa');
    const usuario = aUsuario(rows[0]);
    // Solo el EMPLEADO debe consentir; los demás roles quedan marcados como aceptado.
    const consentimientoAceptado =
      usuario.rol !== 'EMPLEADO' || (await this.contrato.tieneConsentimiento(usuario.id));
    return { ...usuario, consentimientoAceptado };
  }

  /** Registra la aceptación de la política vigente. Aceptarla de nuevo no duplica nada. */
  async aceptar(actor: UsuarioAutenticado, versionPolitica: string): Promise<void> {
    // Solo se acepta la versión vigente de la política: no se puede consentir una versión antigua o inventada.
    if (versionPolitica !== VERSION_POLITICA_DATOS) {
      throw new ErrorHttp(
        400,
        'VERSION_POLITICA',
        `La versión vigente de la política de datos es ${VERSION_POLITICA_DATOS}`,
      );
    }
    // ON CONFLICT DO NOTHING hace idempotente la aceptación; `rowCount` indica si realmente se insertó.
    const { rowCount } = await this.ctx.db.query(
      `INSERT INTO consentimiento (usuario_id, version_politica) VALUES ($1, $2)
       ON CONFLICT (usuario_id, version_politica) DO NOTHING`,
      [actor.id, versionPolitica],
    );
    // Solo se audita la primera aceptación, no las repeticiones.
    if (rowCount) {
      await registrarAuditoria(this.ctx.db, {
        empresaId: actor.empresaId,
        usuarioId: actor.id,
        accion: 'CONSENTIMIENTO',
        entidad: 'consentimiento',
        entidadId: actor.id,
        detalle: { versionPolitica },
      });
    }
  }
}
