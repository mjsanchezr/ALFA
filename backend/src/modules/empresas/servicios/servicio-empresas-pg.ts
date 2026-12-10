// Capa de servicios/datos de CU-02: consultas SQL que sirven de contrato público a CU-01, CU-03 y CU-04.
// Diagramas: componentes (33), empresas/servicios (src > modules > empresas); clases (21), cajas
//   «utility» servicio-empresas-pg, «control» ServicioEmpresasPg.
import {
  VERSION_POLITICA_DATOS,
  type Empresa,
  type EventoDominio,
  type ReglaDeNotificacion,
  type Rol,
  type TipoDeAnticipo,
  type Usuario,
} from '@alfa/shared';
import type { Pool } from 'pg';
import { registrarAuditoria } from '../datos/auditoria';
import type { EntradaAuditoria, ServicioEmpresas } from '../contrato';
import type { Consultor } from '../../../shared/db/transaccion';
import { esUuid } from '../../../shared/http/ids';
import {
  aEmpresa,
  aRegla,
  aTipo,
  aUsuario,
  COLUMNAS_EMPRESA,
  COLUMNAS_TIPO,
  COLUMNAS_USUARIO,
  type FilaEmpresa,
  type FilaRegla,
  type FilaTipo,
  type FilaUsuario,
} from '../datos/filas';

/**
 * Un id mal formado no existe: se responde vacío en vez de dejar que PostgreSQL falle.
 *
 * Secuencia: paso común de 8 recorridos. Por ejemplo, [ACC-02.09] «Leer los datos del usuario con
 *   sesión» (GET /api/auth/yo), paso 9 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-02.08 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:219 (tieneConsentimiento)
 *   Después: ACC-02.10 backend/src/shared/http/ids.ts:29 (esUuid)
 *   Es el paso [SOL-01.12] [SOL-05.13] [SOL-10.13] [SOL-13.14] [SOL-14.13] [EMP-01.11] [EMP-05.12]
 *     [ACC-02.09]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «utility» servicio-empresas-pg, fila «Funciones de apoyo», columna
 *   «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src > modules >
 *   empresas).
 */
const sonUuids = (...ids: string[]) => ids.every(esUuid);

/**
 * Implementación real del contrato de CU-02 sobre PostgreSQL.
 * Es la que usan CU-01, CU-03 y CU-04 a través de `deps.empresas`.
 * Toda consulta con datos de empresa filtra por `empresaId` (RN-13).
 *
 * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
 *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src >
 *   modules > empresas).
 */
export class ServicioEmpresasPg implements ServicioEmpresas {
  /**
   * Recibe el pool de conexiones a PostgreSQL con el que hace sus consultas.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empresas/servicios/servicio-consentimiento.ts:41 (constructor)
   *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  constructor(private readonly db: Pool) {}

  /**
   * Empresa por id; null si el id es inválido o no existe.
   *
   * Secuencia: [SOL-05.21] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   21 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 31.
   *   Antes:   SOL-05.20 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
   *   Después: SOL-05.22 backend/src/modules/empresas/datos/filas.ts:91 (aEmpresa)
   *   También es [SOL-06.23] «Descartar o cancelar la solicitud»; [SOL-07.35] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.24] «Confirmar el pago»; [SOL-10.12] «Descargar la constancia del
   *     pago».
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async obtenerEmpresa(empresaId: string): Promise<Empresa | null> {
    if (!sonUuids(empresaId)) return null;
    const { rows } = await this.db.query<FilaEmpresa>(
      `SELECT ${COLUMNAS_EMPRESA} FROM empresa WHERE id = $1`,
      [empresaId],
    );
    return rows[0] ? aEmpresa(rows[0]) : null;
  }

  /**
   * Tipo de anticipo por id dentro de la empresa; el filtro `empresa_id` impide leer el de otra empresa (RN-13).
   *
   * Secuencia: paso común de 9 recorridos. Por ejemplo, [SOL-01.14] «Guardar el borrador» (POST
   *   /api/solicitudes), paso 14 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
   *     mensaje 20; 05, mensaje 31.
   *   Antes:   SOL-01.13 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1431 (tipoDisponible)
   *   Después: SOL-01.15 backend/src/modules/empresas/datos/filas.ts:136 (aTipo)
   *   Es el paso [SOL-01.14] [SOL-02.16] [SOL-05.16] [SOL-06.32] [SOL-07.16] [SOL-09.33]
   *     [SOL-10.15] [SOL-13.13] [EMP-05.18]. Para seguir otro recorrido, busca su código con el
   *     número siguiente.
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async obtenerTipoAnticipo(empresaId: string, tipoId: string): Promise<TipoDeAnticipo | null> {
    if (!sonUuids(empresaId, tipoId)) return null;
    const { rows } = await this.db.query<FilaTipo>(
      `SELECT ${COLUMNAS_TIPO} FROM tipo_anticipo WHERE id = $1 AND empresa_id = $2`,
      [tipoId, empresaId],
    );
    return rows[0] ? aTipo(rows[0]) : null;
  }

  /**
   * Activos e inactivos, en el orden de `codigo` (igual que `listarTipos` de CU-02).
   *
   * Secuencia: [SOL-14.12] recorrido «Exportar la consulta a Excel» (GET
   *   /api/solicitudes/exportar), paso 12 de 26.
   *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
   *   Antes:   SOL-14.11 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:344 (agregar)
   *   Después: SOL-14.13 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   También es [EMP-01.10] «Registrar al empleado»; [EMP-05.11] «Ver el saldo disponible del
   *     empleado»; [EMP-06.14] «Guardar los cambios del empleado».
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async listarTiposAnticipo(empresaId: string): Promise<TipoDeAnticipo[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaTipo>(
      `SELECT ${COLUMNAS_TIPO} FROM tipo_anticipo WHERE empresa_id = $1 ORDER BY codigo`,
      [empresaId],
    );
    return rows.map(aTipo);
  }

  /**
   * Reglas de aviso de la empresa para un evento (a qué rol y por qué canal se notifica).
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202 (resolverReceptores)
   *   Después: backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   Después: backend/src/modules/empresas/datos/filas.ts:174 (aRegla)
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async listarReglas(empresaId: string, evento: EventoDominio): Promise<ReglaDeNotificacion[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaRegla>(
      `SELECT id, empresa_id, evento, rol_destinatario, canal FROM regla_notificacion
        WHERE empresa_id = $1 AND evento = $2 ORDER BY rol_destinatario, canal`,
      [empresaId, evento],
    );
    return rows.map(aRegla);
  }

  /**
   * Solo usuarios activos: a un usuario desactivado no se le avisa.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202 (resolverReceptores)
   *   Después: backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   Después: backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async listarUsuariosPorRol(empresaId: string, rol: Rol): Promise<Usuario[]> {
    if (!sonUuids(empresaId)) return [];
    const { rows } = await this.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
        WHERE u.empresa_id = $1 AND u.rol = $2 AND u.activo ORDER BY u.email`,
      [empresaId, rol],
    );
    return rows.map(aUsuario);
  }

  /**
   * Cuenta de usuario vinculada al empleado de esa empresa, o null si no tiene.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202 (resolverReceptores)
   *   Después: backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   Después: backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async obtenerUsuarioDeEmpleado(empresaId: string, empleadoId: string): Promise<Usuario | null> {
    if (!sonUuids(empresaId, empleadoId)) return null;
    const { rows } = await this.db.query<FilaUsuario>(
      `SELECT ${COLUMNAS_USUARIO} FROM usuario u
        WHERE u.empresa_id = $1 AND u.empleado_id = $2`,
      [empresaId, empleadoId],
    );
    return rows[0] ? aUsuario(rows[0]) : null;
  }

  /**
   * true si aceptó la versión vigente de la política de datos (RF-EMR-05).
   *
   * Secuencia: [ACC-02.08] recorrido «Leer los datos del usuario con sesión» (GET /api/auth/yo),
   *   paso 8 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-02.07 backend/src/modules/empresas/datos/filas.ts:50 (aUsuario)
   *   Después: ACC-02.09 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   También es [SOL-01.11] «Guardar el borrador»; [SOL-05.12] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async tieneConsentimiento(usuarioId: string): Promise<boolean> {
    if (!sonUuids(usuarioId)) return false;
    const { rowCount } = await this.db.query(
      `SELECT 1 FROM consentimiento WHERE usuario_id = $1 AND version_politica = $2`,
      [usuarioId, VERSION_POLITICA_DATOS],
    );
    return (rowCount ?? 0) > 0;
  }

  /**
   * Registra la auditoría; con `consultor` se une a la transacción de quien llama.
   *
   * Secuencia: paso común de 13 recorridos. Por ejemplo, [SOL-05.30] «Enviar la solicitud» (POST
   *   /api/solicitudes/:id/enviar), paso 30 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 44.
   *   Antes:   SOL-05.29 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   *   Después: SOL-05.31 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
   *   Es el paso [SOL-05.30] [SOL-06.12] [SOL-07.21] [SOL-08.15] [SOL-09.12] [SOL-10.29]
   *     [SOL-14.23] [NOT-01.11] [NOT-07.14] [NOT-08.14] [EMP-01.27] [EMP-06.33] [EMP-07.13]. Para
   *     seguir otro recorrido, busca su código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioEmpresasPg, fila «Implementaciones de los
   *   contratos», columna «Empresas y seguridad (CU-02)»; componentes (33), empresas/servicios (src
   *   > modules > empresas).
   */
  async registrarAuditoria(entrada: EntradaAuditoria, consultor?: Consultor): Promise<void> {
    await registrarAuditoria(consultor ?? this.db, entrada);
  }
}
