// Capa de servicios de CU-02: perfil del usuario autenticado y consentimiento de datos (RF-EMR-05).
// Diagramas: componentes (33), empresas/servicios (src > modules > empresas); clases (21), cajas
//   «type» UsuarioActual, «control» ServicioConsentimiento.
import { VERSION_POLITICA_DATOS, type Usuario } from '@alfa/shared';
import { ErrorHttp, noAutenticado } from '../../../shared/http/errores';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import type { ContextoEmpresas } from '../contexto';
import { aUsuario, COLUMNAS_USUARIO, type FilaUsuario } from '../datos/filas';
import { ServicioEmpresasPg } from './servicio-empresas-pg';

/**
 * Usuario autenticado más si ya aceptó la política de datos vigente.
 *
 * Diagramas: clases (21), caja «type» UsuarioActual, fila «Alias de tipo», columna «Empresas y
 *   seguridad (CU-02)».
 */
export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

/**
 * Usuario autenticado y consentimiento de datos (RF-EMR-05).
 *
 * Diagramas: clases (21), caja «control» ServicioConsentimiento, fila «Servicios», columna
 *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
 *   empresas).
 */
export class ServicioConsentimiento {
  // Se reutiliza la consulta de consentimiento del contrato público de CU-02.
  private readonly contrato: ServicioEmpresasPg;

  /**
   * Recibe el contexto del módulo y crea el servicio del contrato de empresas, del que reutiliza la
   * consulta de consentimiento.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:225 (crearRutasAuthPrivadas)
   * Diagramas: clases (21), caja «control» ServicioConsentimiento, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
  constructor(private readonly ctx: ContextoEmpresas) {
    this.contrato = new ServicioEmpresasPg(ctx.db);
  }

  /**
   * El consentimiento solo se le exige al empleado (antes de su primera solicitud);
   * para los demás roles `consentimientoAceptado` es siempre true.
   *
   * Secuencia: [ACC-02.06] recorrido «Leer los datos del usuario con sesión» (GET /api/auth/yo),
   *   paso 6 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-02.05 backend/src/modules/empresas/rutas/rutas-empresas.ts:241 (ruta GET /api/auth/yo)
   *   Después: ACC-02.07 backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   * Diagramas: clases (21), caja «control» ServicioConsentimiento, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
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

  /**
   * Registra la aceptación de la política vigente. Aceptarla de nuevo no duplica nada.
   *
   * Secuencia: [ACC-03.07] recorrido «Aceptar la política de datos» (POST
   *   /api/auth/consentimiento), paso 7 de 8.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   *   Después: ACC-03.08 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
   * Diagramas: clases (21), caja «control» ServicioConsentimiento, fila «Servicios», columna
   *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
   *   empresas).
   */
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
