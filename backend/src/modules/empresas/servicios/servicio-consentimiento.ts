import { VERSION_POLITICA_DATOS, type Usuario } from '@alfa/shared';
import { ErrorHttp, noAutenticado } from '../../../shared/http/errores';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import type { ContextoEmpresas } from '../contexto';
import { aUsuario, COLUMNAS_USUARIO, type FilaUsuario } from '../datos/filas';
import { ServicioEmpresasPg } from './servicio-empresas-pg';

export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

/** Usuario autenticado y consentimiento de datos (RF-EMR-05). */
export class ServicioConsentimiento {
  private readonly contrato: ServicioEmpresasPg;

  constructor(private readonly ctx: ContextoEmpresas) {
    this.contrato = new ServicioEmpresasPg(ctx.db);
  }

  /**
   * El consentimiento solo se le exige al empleado (antes de su primera solicitud);
   * para los demás roles `consentimientoAceptado` es siempre true.
   */
  async yo(actor: UsuarioAutenticado): Promise<UsuarioActual> {
    const { rows } = await this.ctx.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
         LEFT JOIN empresa e ON e.id = u.empresa_id
        WHERE u.id = $1 AND u.activo AND e.activa IS NOT FALSE`,
      [actor.id],
    );
    // Un token de alguien desactivado (o que ya no existe) deja de servir aquí.
    if (!rows[0]) throw noAutenticado('La cuenta no está activa');
    const usuario = aUsuario(rows[0]);
    const consentimientoAceptado =
      usuario.rol !== 'EMPLEADO' || (await this.contrato.tieneConsentimiento(usuario.id));
    return { ...usuario, consentimientoAceptado };
  }

  /** Registra la aceptación de la política vigente. Aceptarla de nuevo no duplica nada. */
  async aceptar(actor: UsuarioAutenticado, versionPolitica: string): Promise<void> {
    if (versionPolitica !== VERSION_POLITICA_DATOS) {
      throw new ErrorHttp(
        400,
        'VERSION_POLITICA',
        `La versión vigente de la política de datos es ${VERSION_POLITICA_DATOS}`,
      );
    }
    const { rowCount } = await this.ctx.db.query(
      `INSERT INTO consentimiento (usuario_id, version_politica) VALUES ($1, $2)
       ON CONFLICT (usuario_id, version_politica) DO NOTHING`,
      [actor.id, versionPolitica],
    );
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
