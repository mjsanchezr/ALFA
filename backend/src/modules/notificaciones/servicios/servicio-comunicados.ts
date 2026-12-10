/**
 * Notificaciones de RRHH al personal ("comunicados"): crear, consultar, modificar y eliminar.
 * Capa de servicios con sus consultas SQL; la usa `rutas-comunicados.ts`. Son distintas de los
 * avisos de solicitudes (`servicio-notificaciones-pg.ts`): estas las escribe una persona de RRHH.
 *
 * Diagramas: componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32); clases (21), cajas «interface» EnviadorDeCorreo, DatosComunicado, «type»
 *   PaginaDeComunicados, FilaComunicado, «utility» servicio-comunicados, «control»
 *   ServicioComunicados.
 */
import type { ComunicadoEnviado, ComunicadoRecibido, Paginado } from '@alfa/shared';
import type { Pool } from 'pg';
import type { Dependencias } from '../../../dependencias';
import type { Consultor } from '../../../shared/db/transaccion';
import { enTransaccion } from '../../../shared/db/transaccion';
import { noEncontrado } from '../../../shared/http/errores';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import {
  empresaDelUsuario,
  type UsuarioAutenticado,
} from '../../../shared/middleware/autenticacion';

/**
 * Correo de una notificación de RRHH. Se envía en segundo plano: nunca frena la petición.
 *
 * Diagramas: clases (21), caja «interface» EnviadorDeCorreo, fila «Contratos», columna
 *   «Notificaciones (CU-04)».
 */
export interface EnviadorDeCorreo {
  enviar(correo: { para: string; asunto: string; cuerpo: string }): Promise<void>;
}

/**
 * Contenido que escribe RRHH: título y mensaje.
 *
 * Diagramas: clases (21), caja DatosComunicado, fila «Datos de entrada y salida (DTO)», columna
 *   «Notificaciones (CU-04)».
 */
export interface DatosComunicado {
  titulo: string;
  mensaje: string;
}

/**
 * Bandeja de notificaciones de RRHH de una persona y cuántas le faltan por leer.
 *
 * Diagramas: clases (21), caja «type» PaginaDeComunicados, fila «Alias de tipo», columna
 *   «Notificaciones (CU-04)».
 */
export type PaginaDeComunicados = Paginado<ComunicadoRecibido> & { noLeidos: number };

/**
 * Fila de la tabla `comunicado` tal como la devuelve PostgreSQL.
 *
 * Diagramas: clases (21), caja FilaComunicado, fila «Datos de entrada y salida (DTO)», columna
 *   «Notificaciones (CU-04)».
 */
interface FilaComunicado {
  id: string;
  autor_id: string;
  titulo: string;
  mensaje: string;
  fecha_creacion: Date;
  fecha_edicion: Date | null;
}

/** Columnas de `comunicado` (alias `c`) que usan todas las consultas de lectura. */
const COLUMNAS = 'c.id, c.autor_id, c.titulo, c.mensaje, c.fecha_creacion, c.fecha_edicion';

/**
 * Parte común de la respuesta de un comunicado: pasa la fila a formato de API (camelCase, fechas ISO).
 *
 * Secuencia: [NOT-01.13] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
 *   paso 13 de 13.
 *   Historia Crear notificación (Gestión de notificaciones, primer Sprint).
 *   Antes:   NOT-01.12 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 *   Después: la respuesta vuelve a NOT-01.01 frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:264 (crear)
 *   También es [NOT-02.11] «Listar las notificaciones enviadas»; [NOT-03.10] «Listar las
 *     notificaciones recibidas»; [NOT-04.10] «Marcar la notificación como leída»; [NOT-07.17]
 *     «Guardar los cambios de la notificación».
 * Diagramas: clases (21), caja «utility» servicio-comunicados, fila «Funciones de apoyo», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
const base = (f: FilaComunicado) => ({
  id: f.id,
  titulo: f.titulo,
  mensaje: f.mensaje,
  fechaCreacion: f.fecha_creacion.toISOString(),
  fechaEdicion: f.fecha_edicion ? f.fecha_edicion.toISOString() : null,
});

/** Personas activas de la empresa que reciben las notificaciones de RRHH (todas menos el autor). */
const DESTINATARIOS = `SELECT u.id, u.email FROM usuario u
  WHERE u.empresa_id = $1 AND u.activo AND u.id <> $2`;

/**
 * Épica Gestión de notificaciones (Brief v1.1): RRHH crea, consulta, modifica y elimina
 * notificaciones para todo el personal de su empresa. Cada empresa ve solo las suyas (RN-13),
 * y cada cambio queda en la auditoría dentro de la misma transacción.
 *
 * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
 *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
export class ServicioComunicados {
  // Pool para consultas y transacciones; `deps` da acceso a la auditoría; `correo` es opcional (sin él solo hay bandeja).
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:48 (crearRutasComunicados)
  // Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
  //   notificaciones) y Worker de correos (32).
  constructor(
    private readonly db: Pool,
    private readonly deps: Dependencias,
    private readonly correo?: EnviadorDeCorreo,
  ) {}

  /**
   * Historia «Crear notificación».
   *
   * Secuencia: [NOT-01.07] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
   *   paso 7 de 13.
   *   Historia Crear notificación (Gestión de notificaciones, primer Sprint). Diagrama de secuencia
   *     12, mensaje 7.
   *   Antes:   NOT-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   *   Después: NOT-01.08 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async crear(usuario: UsuarioAutenticado, datos: DatosComunicado): Promise<ComunicadoEnviado> {
    const empresaId = empresaDelUsuario(usuario);
    // El comunicado, su auditoría y la lista de destinatarios se guardan juntos: o todo o nada.
    const { fila, destinatarios } = await enTransaccion(this.db, async (c) => {
      const { rows } = await c.query<FilaComunicado>(
        `INSERT INTO comunicado (empresa_id, autor_id, titulo, mensaje)
         VALUES ($1, $2, $3, $4)
         RETURNING id, autor_id, titulo, mensaje, fecha_creacion, fecha_edicion`,
        [empresaId, usuario.id, datos.titulo, datos.mensaje],
      );
      await this.auditar(c, usuario, empresaId, 'COMUNICADO_CREADO', rows[0].id, {
        titulo: datos.titulo,
      });
      const personas = await c.query<{ id: string; email: string }>(DESTINATARIOS, [
        empresaId,
        usuario.id,
      ]);
      return { fila: rows[0], destinatarios: personas.rows };
    });

    // El envío no se espera (sin await) ni afecta la respuesta: un fallo solo se registra.
    // Por correo, a cada persona; si el correo falla, la notificación igual queda en la bandeja.
    if (this.correo) {
      for (const persona of destinatarios) {
        this.correo
          .enviar({
            para: persona.email,
            asunto: `ALFA: ${datos.titulo}`,
            cuerpo: `${datos.mensaje}\n\nPuedes verla en ALFA, en «Avisos».`,
          })
          .catch((err: unknown) => {
            if (process.env.NODE_ENV !== 'test') {
              console.error(`[notificaciones] no se pudo enviar el correo a ${persona.email}`, err);
            }
          });
      }
    }
    return {
      ...base(fila),
      autorId: fila.autor_id,
      destinatarios: destinatarios.length,
      lecturas: 0,
    };
  }

  /**
   * Historia «Consultar notificación» (RRHH): las que envió su empresa, con cuántos la leyeron.
   *
   * Secuencia: [NOT-02.08] recorrido «Listar las notificaciones enviadas» (GET /api/comunicados),
   *   paso 8 de 12.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-02.07 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   *   Después: NOT-02.09 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async listarEnviadas(
    usuario: UsuarioAutenticado,
    p: Paginacion & { offset: number },
  ): Promise<Paginado<ComunicadoEnviado>> {
    const empresaId = empresaDelUsuario(usuario);
    // `lecturas` cuenta quienes ya la abrieron; `destinatarios`, el personal activo de la empresa sin el autor.
    const [pagina, total] = await Promise.all([
      this.db.query<FilaComunicado & { lecturas: number; destinatarios: number }>(
        `SELECT ${COLUMNAS},
                (SELECT count(*)::int FROM comunicado_lectura l WHERE l.comunicado_id = c.id) AS lecturas,
                (SELECT count(*)::int FROM usuario u
                  WHERE u.empresa_id = c.empresa_id AND u.activo AND u.id <> c.autor_id) AS destinatarios
           FROM comunicado c
          WHERE c.empresa_id = $1 AND c.fecha_eliminacion IS NULL
          ORDER BY c.fecha_creacion DESC, c.id DESC
          LIMIT $2 OFFSET $3`,
        [empresaId, p.tamanoPagina, p.offset],
      ),
      this.contar(empresaId),
    ]);
    return paginar(
      pagina.rows.map((f) => ({
        ...base(f),
        autorId: f.autor_id,
        destinatarios: f.destinatarios,
        lecturas: f.lecturas,
      })),
      total,
      p,
    );
  }

  /**
   * Historia «Consultar notificación» (personal): las notificaciones de RRHH de su empresa.
   *
   * Secuencia: [NOT-03.07] recorrido «Listar las notificaciones recibidas» (GET
   *   /api/comunicados/recibidos), paso 7 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-03.06 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   *   Después: NOT-03.08 backend/src/shared/http/paginacion.ts:65 (paginar)
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async listarRecibidas(
    usuario: UsuarioAutenticado,
    p: Paginacion & { offset: number },
  ): Promise<PaginaDeComunicados> {
    // El administrador de la plataforma no pertenece a ninguna empresa: no recibe notificaciones.
    // Quien escribió la notificación no la recibe: la ve en «Notificaciones», no en su bandeja.
    if (!usuario.empresaId) return { ...paginar([], 0, p), noLeidos: 0 };
    const empresaId = usuario.empresaId;
    // Tres consultas en paralelo: la página, el total de la bandeja y cuántas siguen sin leer.
    const [pagina, total, sinLeer] = await Promise.all([
      this.db.query<FilaComunicado & { leido: boolean }>(
        `SELECT ${COLUMNAS},
                EXISTS (SELECT 1 FROM comunicado_lectura l
                         WHERE l.comunicado_id = c.id AND l.usuario_id = $2) AS leido
           FROM comunicado c
          WHERE c.empresa_id = $1 AND c.fecha_eliminacion IS NULL AND c.autor_id <> $2
          ORDER BY c.fecha_creacion DESC, c.id DESC
          LIMIT $3 OFFSET $4`,
        [empresaId, usuario.id, p.tamanoPagina, p.offset],
      ),
      this.contar(empresaId, usuario.id),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM comunicado c
          WHERE c.empresa_id = $1 AND c.fecha_eliminacion IS NULL AND c.autor_id <> $2
            AND NOT EXISTS (SELECT 1 FROM comunicado_lectura l
                             WHERE l.comunicado_id = c.id AND l.usuario_id = $2)`,
        [empresaId, usuario.id],
      ),
    ]);
    return {
      ...paginar(
        pagina.rows.map((f) => ({ ...base(f), leido: f.leido })),
        total,
        p,
      ),
      noLeidos: sinLeer.rows[0].total,
    };
  }

  /**
   * Marca una notificación de su empresa como leída. Repetirlo no cambia nada.
   *
   * Secuencia: [NOT-04.08] recorrido «Marcar la notificación como leída» (PATCH
   *   /api/comunicados/:id/leido), paso 8 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-04.07 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: NOT-04.09 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:401 (cargar)
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async marcarLeido(usuario: UsuarioAutenticado, id: string): Promise<ComunicadoRecibido> {
    const fila = await this.cargar(this.db, usuario, id);
    await this.db.query(
      `INSERT INTO comunicado_lectura (comunicado_id, usuario_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [id, usuario.id],
    );
    return { ...base(fila), leido: true };
  }

  /** Historia «Modificar notificación»: corrige el título o el mensaje; queda marcada como editada. */
  // [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 4 SERVICIO, TRANSACCIÓN SQL Y AUDITORÍA]
  // Viene de `PUT /api/comunicados/:id` en `rutas/rutas-comunicados.ts`.
  // 1. Abre transacción (`enTransaccion`) y bloquea la fila con `this.cargar(..., true)` (`FOR UPDATE`, filtrando por `empresa_id` del token).
  // 2. Ejecuta `UPDATE comunicado SET titulo..., mensaje..., fecha_edicion = now()` en PostgreSQL.
  // 3. Audita `COMUNICADO_MODIFICADO` en la misma transacción (vía CU-02 `deps.empresas.registrarAuditoria`).
  // 4. REGRESA la notificación actualizada con conteos de destinatarios y lecturas -> `NotificacionesRrhh.tsx` refresca la lista.
  // Secuencia: [NOT-07.09] recorrido «Guardar los cambios de la notificación» (PUT
  //   /api/comunicados/:id), paso 9 de 17.
  //   Historia Modificar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   NOT-07.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: NOT-07.10 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
  // Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
  //   notificaciones) y Worker de correos (32).
  async modificar(
    usuario: UsuarioAutenticado,
    id: string,
    cambios: Partial<DatosComunicado>,
  ): Promise<ComunicadoEnviado> {
    const empresaId = empresaDelUsuario(usuario);
    await enTransaccion(this.db, async (c) => {
      await this.cargar(c, usuario, id, true);
      await c.query(
        `UPDATE comunicado
            SET titulo = COALESCE($2, titulo), mensaje = COALESCE($3, mensaje), fecha_edicion = now()
          WHERE id = $1`,
        [id, cambios.titulo ?? null, cambios.mensaje ?? null],
      );
      await this.auditar(c, usuario, empresaId, 'COMUNICADO_MODIFICADO', id, {
        campos: Object.keys(cambios),
      });
    });
    const enviada = await this.obtenerEnviada(empresaId, id);
    if (!enviada) throw noEncontrado('Notificación no encontrada');
    return enviada;
  }

  /** Historia «Eliminar notificación»: deja de verse en las bandejas; no se borra de la base. */
  // [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 4 SERVICIO, TRANSACCIÓN SQL Y AUDITORÍA]
  // Viene de `DELETE /api/comunicados/:id` en `rutas/rutas-comunicados.ts`.
  // 1. Abre transacción y verifica pertenencia a la empresa con `this.cargar(..., true)` (`FOR UPDATE`).
  // 2. Hace baja lógica en PostgreSQL: `UPDATE comunicado SET fecha_eliminacion = now()` (no borra la fila).
  // 3. Audita `COMUNICADO_ELIMINADO` en la misma transacción (CU-02).
  // 4. REGRESA 204 -> `NotificacionesRrhh.tsx` recarga la lista y desaparece de todas las bandejas.
  // Secuencia: [NOT-08.09] recorrido «Eliminar la notificación» (DELETE /api/comunicados/:id), paso
  //   9 de 15.
  //   Historia Eliminar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   NOT-08.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: NOT-08.10 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
  // Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
  //   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
  //   notificaciones) y Worker de correos (32).
  async eliminar(usuario: UsuarioAutenticado, id: string): Promise<void> {
    const empresaId = empresaDelUsuario(usuario);
    await enTransaccion(this.db, async (c) => {
      await this.cargar(c, usuario, id, true);
      await c.query(`UPDATE comunicado SET fecha_eliminacion = now() WHERE id = $1`, [id]);
      await this.auditar(c, usuario, empresaId, 'COMUNICADO_ELIMINADO', id, {});
    });
  }

  /**
   * Una notificación enviada por RRHH con sus conteos, o null si no existe, se eliminó o es de otra empresa.
   *
   * Secuencia: [NOT-07.16] recorrido «Guardar los cambios de la notificación» (PUT
   *   /api/comunicados/:id), paso 16 de 17.
   *   Historia Modificar notificación (Gestión de notificaciones, segundo Sprint).
   *   Antes:   NOT-07.15 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
   *   Después: NOT-07.17 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85 (base)
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  private async obtenerEnviada(empresaId: string, id: string): Promise<ComunicadoEnviado | null> {
    const { rows } = await this.db.query<
      FilaComunicado & { lecturas: number; destinatarios: number }
    >(
      `SELECT ${COLUMNAS},
              (SELECT count(*)::int FROM comunicado_lectura l WHERE l.comunicado_id = c.id) AS lecturas,
              (SELECT count(*)::int FROM usuario u
                WHERE u.empresa_id = c.empresa_id AND u.activo AND u.id <> c.autor_id) AS destinatarios
         FROM comunicado c
        WHERE c.id = $1 AND c.empresa_id = $2 AND c.fecha_eliminacion IS NULL`,
      [id, empresaId],
    );
    const f = rows[0];
    return f
      ? { ...base(f), autorId: f.autor_id, destinatarios: f.destinatarios, lecturas: f.lecturas }
      : null;
  }

  /**
   * Notificación vigente de la empresa del usuario. Si no existe, está eliminada o es de otra
   * empresa, responde 404: no se revela que exista en otra empresa (RN-13).
   *
   * Secuencia: [NOT-04.09] recorrido «Marcar la notificación como leída» (PATCH
   *   /api/comunicados/:id/leido), paso 9 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-04.08 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:284 (marcarLeido)
   *   Después: NOT-04.10 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85 (base)
   *   También es [NOT-07.12] «Guardar los cambios de la notificación»; [NOT-08.12] «Eliminar la
   *     notificación».
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  private async cargar(
    db: Consultor,
    usuario: UsuarioAutenticado,
    id: string,
    bloquear = false,
  ): Promise<FilaComunicado> {
    const { rows } = await db.query<FilaComunicado>(
      `SELECT ${COLUMNAS} FROM comunicado c
        WHERE c.id = $1 AND c.empresa_id = $2 AND c.fecha_eliminacion IS NULL
        ${bloquear ? 'FOR UPDATE' : ''}`,
      [id, usuario.empresaId],
    );
    if (!rows[0]) throw noEncontrado('Notificación no encontrada');
    return rows[0];
  }

  /**
   * Notificaciones vigentes de la empresa; con `sinAutor`, sin las que escribió esa persona.
   *
   * Secuencia: [NOT-02.10] recorrido «Listar las notificaciones enviadas» (GET /api/comunicados),
   *   paso 10 de 12.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-02.09 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   *   Después: NOT-02.11 backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85 (base)
   *   También es [NOT-03.09] «Listar las notificaciones recibidas».
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  private async contar(empresaId: string, sinAutor?: string): Promise<number> {
    const { rows } = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM comunicado
        WHERE empresa_id = $1 AND fecha_eliminacion IS NULL
          AND ($2::uuid IS NULL OR autor_id <> $2::uuid)`,
      [empresaId, sinAutor ?? null],
    );
    return rows[0].total;
  }

  /**
   * Registra la acción en la auditoría de la empresa usando la misma transacción que el cambio.
   *
   * Secuencia: [NOT-01.10] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
   *   paso 10 de 13.
   *   Historia Crear notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-01.09 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   *   Después: NOT-01.11 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244 (registrarAuditoria)
   *   También es [NOT-07.13] «Guardar los cambios de la notificación»; [NOT-08.13] «Eliminar la
   *     notificación».
   * Diagramas: clases (21), caja «control» ServicioComunicados, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  private auditar(
    c: Consultor,
    usuario: UsuarioAutenticado,
    empresaId: string,
    accion: string,
    id: string,
    detalle: Record<string, unknown>,
  ) {
    return this.deps.empresas.registrarAuditoria(
      { empresaId, usuarioId: usuario.id, accion, entidad: 'comunicado', entidadId: id, detalle },
      c,
    );
  }
}
