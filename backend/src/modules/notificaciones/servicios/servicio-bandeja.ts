/**
 * Bandeja de avisos internos del usuario (CU-04, RF-NOT-05). Capa de servicios con sus
 * consultas SQL; la usan las rutas de `rutas-notificaciones.ts`.
 *
 * Diagramas: componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32); clases (21), cajas «type» PaginaDeAvisos, «control» ServicioBandeja.
 */
import type { Notificacion, Paginado } from '@alfa/shared';
import type { Pool } from 'pg';
import { accesoDenegado, noEncontrado } from '../../../shared/http/errores';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import {
  empresaDelUsuario,
  type UsuarioAutenticado,
} from '../../../shared/middleware/autenticacion';
import { aNotificacion, COLUMNAS_NOTIFICACION, type FilaNotificacion } from '../datos/filas';

/**
 * Respuesta de la bandeja: la página y el total de avisos sin leer del usuario.
 *
 * Diagramas: clases (21), caja «type» PaginaDeAvisos, fila «Alias de tipo», columna «Notificaciones
 *   (CU-04)».
 */
export type PaginaDeAvisos = Paginado<Notificacion> & { noLeidas: number };

/**
 * Bandeja de avisos del usuario autenticado (RF-NOT-05). Solo muestra los avisos del
 * canal APP y únicamente los suyos: un usuario nunca ve ni modifica los de otro.
 *
 * Diagramas: clases (21), caja «control» ServicioBandeja, fila «Servicios», columna «Notificaciones
 *   (CU-04)»; componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32).
 */
export class ServicioBandeja {
  /**
   * Recibe el pool de conexiones a PostgreSQL con el que consulta los avisos.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/rutas/rutas-notificaciones.ts:34 (crearRutasNotificaciones)
   * Diagramas: clases (21), caja «control» ServicioBandeja, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  constructor(private readonly db: Pool) {}

  /**
   * Lista los avisos APP del usuario, del más reciente al más antiguo, con filtro opcional por leídos.
   *
   * Secuencia: [NOT-05.07] recorrido «Listar los avisos de las solicitudes» (GET
   *   /api/notificaciones), paso 7 de 10.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-05.06 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   *   Después: NOT-05.08 backend/src/shared/http/paginacion.ts:65 (paginar)
   * Diagramas: clases (21), caja «control» ServicioBandeja, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async listar(
    usuario: UsuarioAutenticado,
    p: Paginacion & { offset: number },
    leida?: boolean,
  ): Promise<PaginaDeAvisos> {
    // El administrador de la plataforma no pertenece a ninguna empresa: no tiene bandeja.
    if (usuario.rol === 'ADMIN_PLATAFORMA') return { ...paginar([], 0, p), noLeidas: 0 };
    const empresaId = empresaDelUsuario(usuario);

    // $1 usuario, $2 empresa, $3 filtro de lectura (null = todos).
    const donde = `n.usuario_id = $1 AND n.empresa_id = $2 AND n.canal = 'APP'
            AND ($3::boolean IS NULL OR n.leida = $3::boolean)`;
    const filtros = [usuario.id, empresaId, leida ?? null];

    const [pagina, sinLeer] = await Promise.all([
      this.db.query<FilaNotificacion & { total: string }>(
        `SELECT ${COLUMNAS_NOTIFICACION}, count(*) OVER () AS total
           FROM notificacion n
          WHERE ${donde}
          ORDER BY n.fecha_creacion DESC, n.id DESC
          LIMIT $4 OFFSET $5`,
        [...filtros, p.tamanoPagina, p.offset],
      ),
      // Las no leídas no dependen del filtro de la lista.
      this.db.query<{ total: string }>(
        `SELECT count(*) AS total FROM notificacion n
          WHERE n.usuario_id = $1 AND n.empresa_id = $2 AND n.canal = 'APP' AND NOT n.leida`,
        [usuario.id, empresaId],
      ),
    ]);

    let total = Number(pagina.rows[0]?.total ?? 0);
    if (pagina.rows.length === 0 && p.offset > 0) {
      // Página fuera de rango: la ventana no trae el total, se cuenta aparte.
      const { rows } = await this.db.query<{ total: string }>(
        `SELECT count(*) AS total FROM notificacion n WHERE ${donde}`,
        filtros,
      );
      total = Number(rows[0].total);
    }
    return {
      ...paginar(pagina.rows.map(aNotificacion), total, p),
      noLeidas: Number(sinLeer.rows[0].total),
    };
  }

  /**
   * Marca un aviso propio como leído. Repetirlo no cambia nada (idempotente).
   *
   * Secuencia: [NOT-06.08] recorrido «Marcar el aviso como leído» (PATCH
   *   /api/notificaciones/:id/leida), paso 8 de 9.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   NOT-06.07 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: NOT-06.09 backend/src/modules/notificaciones/datos/filas.ts:45 (aNotificacion)
   * Diagramas: clases (21), caja «control» ServicioBandeja, fila «Servicios», columna
   *   «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
   *   notificaciones) y Worker de correos (32).
   */
  async marcarLeida(usuario: UsuarioAutenticado, id: string): Promise<Notificacion> {
    const { rows } = await this.db.query<{ usuario_id: string }>(
      `SELECT usuario_id FROM notificacion WHERE id = $1 AND canal = 'APP'`,
      [id],
    );
    if (!rows[0]) throw noEncontrado('Aviso no encontrado');
    // Existe pero es de otra persona (de esta o de otra empresa): RN-13.
    if (rows[0].usuario_id !== usuario.id) throw accesoDenegado();

    const { rows: actualizadas } = await this.db.query<FilaNotificacion>(
      `UPDATE notificacion n SET leida = TRUE
        WHERE n.id = $1 AND n.usuario_id = $2 AND n.canal = 'APP'
       RETURNING ${COLUMNAS_NOTIFICACION}`,
      [id, usuario.id],
    );
    if (!actualizadas[0]) throw noEncontrado('Aviso no encontrado');
    return aNotificacion(actualizadas[0]);
  }
}
