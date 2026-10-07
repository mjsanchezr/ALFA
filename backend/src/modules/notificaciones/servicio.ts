import type { Pool } from 'pg';
import {
  CANALES_NOTIFICACION,
  DESTINATARIOS_POR_DEFECTO,
  EVENTOS_DOMINIO,
  type CanalNotificacion,
  type Destinatario,
  type EstadoEnvio,
  type EventoDominio,
  type EventoSolicitud,
  type Usuario,
} from '@alfa/shared';
import { noEncontrado } from '../../shared/http/errores';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type { ServicioEmpresas } from '../empresas/contrato';
import {
  COLA_CORREOS,
  type Notificacion,
  type ParametrosListarNotificaciones,
  type ParametrosMarcarLeida,
  type ResultadoNotificaciones,
  type ServicioNotificaciones,
  type TrabajoCorreo,
} from './contrato';

/**
 * CU-04 solo necesita de CU-02 las reglas de la empresa y la resolución de
 * destinatarios a usuarios. Se pide por el contrato (no por duck typing).
 */
export interface DependenciasNotificaciones {
  empresas: Pick<
    ServicioEmpresas,
    'listarReglas' | 'listarUsuariosPorRol' | 'obtenerUsuarioDeEmpleado' | 'obtenerEmpresa'
  >;
}

/** Cola de trabajos (pg-boss). Se define mínimo para no acoplarse a su API completa. */
export interface Encolador {
  send(cola: string, datos: object): Promise<string | null>;
}

/** Título y mensaje de cada evento (tabla de CU-04, sección 6.4 de docs/proyecto-alfa.md). */
const TEXTOS: Record<EventoDominio, { titulo: string; mensaje: (motivo?: string) => string }> = {
  solicitud_en_revision: {
    titulo: 'Nueva solicitud lista para revisión',
    mensaje: () => 'Una solicitud de anticipo quedó lista para la revisión de RRHH.',
  },
  solicitud_aprobada: {
    titulo: 'Solicitud aprobada',
    mensaje: () => 'Una solicitud de anticipo fue aprobada y se emitió su instrucción de pago.',
  },
  solicitud_rechazada: {
    titulo: 'Solicitud rechazada',
    mensaje: (motivo) =>
      motivo
        ? `Tu solicitud de anticipo fue rechazada. Motivo: ${motivo}`
        : 'Tu solicitud de anticipo fue rechazada.',
  },
  solicitud_cancelada: {
    titulo: 'Solicitud cancelada',
    mensaje: () => 'Una solicitud de anticipo fue cancelada por el empleado.',
  },
  pago_confirmado: {
    titulo: 'Pago confirmado',
    mensaje: () => 'Se confirmó el pago de una solicitud de anticipo.',
  },
};

const COLUMNAS =
  'id, usuario_id, solicitud_id, evento, canal, titulo, mensaje, estado_envio, leida, fecha_creacion';

interface FilaNotificacion {
  id: string;
  usuario_id: string;
  solicitud_id: string | null;
  evento: EventoDominio;
  canal: CanalNotificacion;
  titulo: string;
  mensaje: string;
  estado_envio: EstadoEnvio;
  leida: boolean;
  fecha_creacion: Date | string;
}

const aNotificacion = (f: FilaNotificacion): Notificacion => ({
  id: f.id,
  usuarioId: f.usuario_id,
  solicitudId: f.solicitud_id,
  evento: f.evento,
  canal: f.canal,
  titulo: f.titulo,
  mensaje: f.mensaje,
  estadoEnvio: f.estado_envio,
  leida: f.leida,
  fechaCreacion:
    f.fecha_creacion instanceof Date ? f.fecha_creacion.toISOString() : String(f.fecha_creacion),
});

/** Un destinatario de un aviso, ya resuelto a (rol/empleado, canal). */
interface Objetivo {
  rol: Destinatario;
  canal: CanalNotificacion;
}

/**
 * Implementación real de CU-04 Notificaciones sobre PostgreSQL. Responsable: José Berroterán.
 *
 * Ante cada `EventoSolicitud` que publica CU-01 en el bus (UC-04.1):
 *   1. resuelve los destinatarios con las reglas de la empresa (o los de RN-10 por defecto),
 *   2. crea un aviso en la bandeja de cada usuario y canal (tabla `notificacion`),
 *   3. encola en pg-boss los avisos de canal CORREO para que el worker los envíe.
 * El envío nunca bloquea ni hace fallar la operación que originó el evento (RNF-10).
 */
export class ServicioNotificacionesPg implements ServicioNotificaciones {
  constructor(
    private readonly db: Pool,
    private readonly deps: DependenciasNotificaciones,
    private readonly boss?: Encolador,
  ) {}

  registrarSuscriptores(bus: BusDeEventos): void {
    for (const evento of EVENTOS_DOMINIO) {
      bus.suscribir(evento, async (e: EventoSolicitud) => {
        try {
          await this.procesar(e);
        } catch (error: unknown) {
          const mensaje = error instanceof Error ? error.message : String(error);
          // RNF-10: un fallo al avisar no debe propagarse a la operación de CU-01.
          console.error(`[Notificaciones] Error procesando evento ${e.evento}:`, mensaje);
        }
      });
    }
  }

  /** UC-04.1: resuelve destinatarios, crea los avisos y encola los correos. */
  private async procesar(evento: EventoSolicitud): Promise<void> {
    const { empresaId, solicitudId, empleadoId, motivo } = evento;
    const objetivos = await this.resolverObjetivos(empresaId, evento.evento);
    if (objetivos.length === 0) return;

    const texto = TEXTOS[evento.evento];
    const titulo = texto.titulo;
    const mensaje = texto.mensaje(motivo);

    const usuariosPorRol = new Map<Destinatario, Usuario[]>();
    const vistos = new Set<string>();

    for (const { rol, canal } of objetivos) {
      if (!usuariosPorRol.has(rol)) {
        usuariosPorRol.set(rol, await this.usuariosDe(empresaId, empleadoId, rol));
      }
      for (const usuario of usuariosPorRol.get(rol)!) {
        const clave = `${usuario.id}:${canal}`;
        if (vistos.has(clave)) continue; // un usuario no recibe dos veces el mismo aviso por canal
        vistos.add(clave);
        await this.crear(empresaId, usuario, solicitudId, evento.evento, canal, titulo, mensaje);
      }
    }
  }

  /** Reglas configuradas por la empresa (RF-NOT-07) o, si no hay, las de RN-10 por defecto. */
  private async resolverObjetivos(empresaId: string, evento: EventoDominio): Promise<Objetivo[]> {
    const reglas = await this.deps.empresas.listarReglas(empresaId, evento);
    if (reglas.length > 0) {
      return reglas.map((r) => ({ rol: r.rolDestinatario, canal: r.canal }));
    }
    const empresa = await this.deps.empresas.obtenerEmpresa(empresaId);
    const perfil = empresa?.perfil ?? 'GRANDE';
    // Por defecto se avisa por los dos canales: bandeja en la app y correo.
    return DESTINATARIOS_POR_DEFECTO[perfil][evento].flatMap((rol) =>
      CANALES_NOTIFICACION.map((canal) => ({ rol, canal })),
    );
  }

  /** Usuarios activos detrás de un destinatario (el empleado solicitante o un rol). */
  private async usuariosDe(
    empresaId: string,
    empleadoId: string,
    rol: Destinatario,
  ): Promise<Usuario[]> {
    if (rol === 'EMPLEADO_SOLICITANTE') {
      const usuario = await this.deps.empresas.obtenerUsuarioDeEmpleado(empresaId, empleadoId);
      return usuario ? [usuario] : [];
    }
    return this.deps.empresas.listarUsuariosPorRol(empresaId, rol);
  }

  private async crear(
    empresaId: string,
    usuario: Usuario,
    solicitudId: string | null,
    evento: EventoDominio,
    canal: CanalNotificacion,
    titulo: string,
    mensaje: string,
  ): Promise<void> {
    // El aviso en la app se entrega al instante; el correo queda PENDIENTE para el worker.
    const estadoEnvio: EstadoEnvio = canal === 'APP' ? 'ENVIADO' : 'PENDIENTE';
    const fechaEnvio = canal === 'APP' ? new Date() : null;

    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO notificacion
         (empresa_id, usuario_id, solicitud_id, evento, canal, titulo, mensaje, estado_envio, fecha_envio)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [empresaId, usuario.id, solicitudId, evento, canal, titulo, mensaje, estadoEnvio, fechaEnvio],
    );

    if (canal === 'CORREO' && this.boss) {
      const trabajo: TrabajoCorreo = {
        notificacionId: rows[0].id,
        para: usuario.email,
        asunto: titulo,
        cuerpo: mensaje,
        evento,
      };
      await this.boss.send(COLA_CORREOS, trabajo);
    }
  }

  async listarPorUsuario(params: ParametrosListarNotificaciones): Promise<ResultadoNotificaciones> {
    // La bandeja muestra los avisos en la app (RF-NOT-05); el canal CORREO es seguimiento de envíos.
    const condiciones = ['empresa_id = $1', 'usuario_id = $2', "canal = 'APP'"];
    const valores: unknown[] = [params.empresaId, params.usuarioId];
    if (params.leida !== undefined) {
      valores.push(params.leida);
      condiciones.push(`leida = $${valores.length}`);
    }
    const where = condiciones.join(' AND ');

    const { rows } = await this.db.query<FilaNotificacion & { total: string }>(
      `SELECT ${COLUMNAS}, count(*) OVER () AS total
         FROM notificacion
        WHERE ${where}
        ORDER BY fecha_creacion DESC, id
        LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, params.tamanoPagina, params.offset],
    );

    const { rows: conteo } = await this.db.query<{ no_leidas: number }>(
      `SELECT count(*)::int AS no_leidas
         FROM notificacion
        WHERE empresa_id = $1 AND usuario_id = $2 AND canal = 'APP' AND leida = false`,
      [params.empresaId, params.usuarioId],
    );

    return {
      datos: rows.map(aNotificacion),
      total: Number(rows[0]?.total ?? 0),
      noLeidas: conteo[0]?.no_leidas ?? 0,
    };
  }

  async marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion> {
    // RN-13: solo avisos de la propia empresa y del propio usuario; si no, 404 (no se revela).
    const { rows } = await this.db.query<FilaNotificacion>(
      `UPDATE notificacion
          SET leida = true
        WHERE id = $1 AND empresa_id = $2 AND usuario_id = $3 AND canal = 'APP'
        RETURNING ${COLUMNAS}`,
      [params.id, params.empresaId, params.usuarioId],
    );
    if (!rows[0]) throw noEncontrado('Notificación no encontrada');
    return aNotificacion(rows[0]);
  }
}
