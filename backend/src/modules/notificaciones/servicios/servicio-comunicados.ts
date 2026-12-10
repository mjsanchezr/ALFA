/**
 * Notificaciones de RRHH al personal ("comunicados"): crear, consultar, modificar y eliminar.
 * Capa de servicios con sus consultas SQL; la usa `rutas-comunicados.ts`. Son distintas de los
 * avisos de solicitudes (`servicio-notificaciones-pg.ts`): estas las escribe una persona de RRHH.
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

/** Correo de una notificación de RRHH. Se envía en segundo plano: nunca frena la petición. */
export interface EnviadorDeCorreo {
  enviar(correo: { para: string; asunto: string; cuerpo: string }): Promise<void>;
}

/** Contenido que escribe RRHH: título y mensaje. */
export interface DatosComunicado {
  titulo: string;
  mensaje: string;
}

/** Bandeja de notificaciones de RRHH de una persona y cuántas le faltan por leer. */
export type PaginaDeComunicados = Paginado<ComunicadoRecibido> & { noLeidos: number };

/** Fila de la tabla `comunicado` tal como la devuelve PostgreSQL. */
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

/** Parte común de la respuesta de un comunicado: pasa la fila a formato de API (camelCase, fechas ISO). */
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
 */
export class ServicioComunicados {
  // Pool para consultas y transacciones; `deps` da acceso a la auditoría; `correo` es opcional (sin él solo hay bandeja).
  constructor(
    private readonly db: Pool,
    private readonly deps: Dependencias,
    private readonly correo?: EnviadorDeCorreo,
  ) {}

  /** Historia «Crear notificación». */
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

  /** Historia «Consultar notificación» (RRHH): las que envió su empresa, con cuántos la leyeron. */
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

  /** Historia «Consultar notificación» (personal): las notificaciones de RRHH de su empresa. */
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

  /** Marca una notificación de su empresa como leída. Repetirlo no cambia nada. */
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
  async eliminar(usuario: UsuarioAutenticado, id: string): Promise<void> {
    const empresaId = empresaDelUsuario(usuario);
    await enTransaccion(this.db, async (c) => {
      await this.cargar(c, usuario, id, true);
      await c.query(`UPDATE comunicado SET fecha_eliminacion = now() WHERE id = $1`, [id]);
      await this.auditar(c, usuario, empresaId, 'COMUNICADO_ELIMINADO', id, {});
    });
  }

  /** Una notificación enviada por RRHH con sus conteos, o null si no existe, se eliminó o es de otra empresa. */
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

  /** Notificaciones vigentes de la empresa; con `sinAutor`, sin las que escribió esa persona. */
  private async contar(empresaId: string, sinAutor?: string): Promise<number> {
    const { rows } = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM comunicado
        WHERE empresa_id = $1 AND fecha_eliminacion IS NULL
          AND ($2::uuid IS NULL OR autor_id <> $2::uuid)`,
      [empresaId, sinAutor ?? null],
    );
    return rows[0].total;
  }

  /** Registra la acción en la auditoría de la empresa usando la misma transacción que el cambio. */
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
