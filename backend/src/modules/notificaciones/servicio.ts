import type { Pool } from 'pg';
import { DESTINATARIOS_POR_DEFECTO } from '@alfa/shared';
import type { EventoSolicitud, EventoDominio } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type {
  ServicioNotificaciones,
  ParametrosListarNotificaciones,
  ResultadoNotificacionesPaginado,
  ParametrosMarcarLeida,
  Notificacion,
  TrabajoCorreo,
} from './contrato';
import { COLA_CORREOS } from './contrato';

export interface DependenciasServicio {
  empresas?:
    | {
        listarReglas?: (empresaId: string, evento?: unknown) => Promise<unknown>;
        obtenerPerfil?: (empresaId: string) => Promise<unknown>;
        obtenerEmpresa?: (empresaId: string) => Promise<unknown>;
        obtenerUsuarioDeEmpleado?: (empresaId: string, empleadoId: string) => Promise<unknown>;
        obtenerUsuarioPorEmpleado?: (empresaId: string, empleadoId: string) => Promise<unknown>;
        listarUsuariosPorRol?: (empresaId: string, rol?: unknown) => Promise<unknown>;
        obtenerUsuariosPorRol?: (empresaId: string, rol?: unknown) => Promise<unknown>;
        obtenerUsuariosRol?: (empresaId: string, rol?: unknown) => Promise<unknown>;
        [key: string]: unknown;
      }
    | Record<string, unknown>;
}

interface BossClient {
  send(name: string, data?: unknown, options?: unknown): Promise<unknown>;
}

interface DbClient {
  query(sql: string, params?: unknown[]): Promise<unknown>;
}

export class ServicioNotificacionesPg implements ServicioNotificaciones {
  constructor(
    private readonly db: Pool | DbClient,
    private readonly deps: DependenciasServicio = {},
    private readonly boss?: BossClient,
  ) {}

  registrarSuscriptores(bus: BusDeEventos): void {
    const eventos: EventoDominio[] = [
      'solicitud_en_revision',
      'solicitud_aprobada',
      'solicitud_rechazada',
      'solicitud_cancelada',
      'pago_confirmado',
    ];

    for (const nombreEvento of eventos) {
      bus.suscribir(nombreEvento, async (evento: unknown) => {
        try {
          await this.procesarEventoSolicitud(evento as Record<string, unknown>, nombreEvento);
        } catch (error: unknown) {
          const mensajeError = error instanceof Error ? error.message : String(error);
          console.error(`[Notificaciones] Error procesando evento ${nombreEvento}:`, mensajeError);
        }
      });
    }
  }

  private extraeUsuarios(res: unknown): Array<{ id: string; email: string }> {
    if (!res) return [];

    let items: unknown[] = Array.isArray(res) ? res : [res];
    if (typeof res === 'object' && res !== null) {
      const obj = res as Record<string, unknown>;
      if (Array.isArray(obj.rows)) items = obj.rows;
      else if (Array.isArray(obj.items)) items = obj.items;
      else if (Array.isArray(obj.usuarios)) items = obj.usuarios;
    }

    const resultado: Array<{ id: string; email: string }> = [];

    for (const item of items) {
      if (!item) continue;
      if (typeof item === 'string') {
        resultado.push({ id: item, email: item });
      } else if (typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const id =
          obj.id || obj.usuarioId || obj.usuario_id || obj.idUsuario || obj.email || obj.correo;

        const email =
          obj.email || obj.correo || obj.para || obj.usuarioEmail || obj.usuario_email || id;

        if (id) {
          resultado.push({ id: String(id), email: String(email || id) });
        }
      }
    }
    return resultado;
  }

  private async procesarEventoSolicitud(
    evento: Record<string, unknown>,
    nombreEventoRegistrado?: string,
  ): Promise<void> {
    if (!evento) return;

    const empresaObj = evento.empresa as Record<string, unknown> | undefined;
    const empresaId =
      (evento.empresaId as string) ||
      (evento.empresa_id as string) ||
      (typeof evento.empresa === 'string' ? evento.empresa : (empresaObj?.id as string));

    if (!empresaId) return;

    const solicitudObj = evento.solicitud as Record<string, unknown> | undefined;
    const solicitudId =
      (evento.solicitudId as string) ||
      (evento.solicitud_id as string) ||
      (solicitudObj?.id as string) ||
      (solicitudObj?.solicitudId as string) ||
      (typeof evento.solicitud === 'string' ? evento.solicitud : (evento.id as string)) ||
      '';

    const empleadoObj = evento.empleado as Record<string, unknown> | undefined;
    const solicitanteObj = evento.solicitante as Record<string, unknown> | undefined;

    const empleadoId =
      (evento.empleadoId as string) ||
      (evento.empleado_id as string) ||
      (evento.solicitanteId as string) ||
      (evento.solicitante_id as string) ||
      (evento.idEmpleado as string) ||
      (typeof evento.empleado === 'string'
        ? evento.empleado
        : (empleadoObj?.id as string) || (empleadoObj?.empleadoId as string)) ||
      (typeof evento.solicitante === 'string'
        ? evento.solicitante
        : (solicitanteObj?.id as string)) ||
      '';

    const eventoNombre =
      (evento.evento as string) ||
      (evento.nombreEvento as string) ||
      (evento.nombre as string) ||
      nombreEventoRegistrado ||
      'solicitud_aprobada';

    let destinatariosCrudos: unknown[] = [];

    const depsEmpresas = this.deps.empresas as Record<string, unknown> | undefined;

    // 1. Obtención de reglas configuradas
    if (depsEmpresas && typeof depsEmpresas.listarReglas === 'function') {
      const fn = depsEmpresas.listarReglas as (
        empresaId: string,
        evento: string,
      ) => Promise<unknown>;
      const resReglas = await fn(empresaId, eventoNombre);
      if (Array.isArray(resReglas)) {
        destinatariosCrudos = resReglas;
      } else if (resReglas && typeof resReglas === 'object') {
        const obj = resReglas as Record<string, unknown>;
        const arr = (obj.destinatarios || obj.roles || obj.reglas) as unknown[];
        if (Array.isArray(arr) && arr.length > 0) {
          destinatariosCrudos = arr;
        } else {
          const foundArr = Object.values(obj).find((v) => Array.isArray(v)) as unknown[];
          if (foundArr) {
            destinatariosCrudos = foundArr;
          } else if (obj.rolDestinatario || obj.destinatario) {
            destinatariosCrudos = [resReglas];
          }
        }
      }
    }

    // 2. Normalizar destinatarios
    let destinatariosConfig: string[] = destinatariosCrudos
      .map((d) => {
        if (typeof d === 'string') return d;
        if (d && typeof d === 'object') {
          const obj = d as Record<string, unknown>;
          return (obj.rolDestinatario ||
            obj.rol_destinatario ||
            obj.destinatario ||
            obj.rol ||
            obj.id ||
            obj.tipo) as string;
        }
        return null;
      })
      .filter((d): d is string => typeof d === 'string' && d.length > 0);

    // 3. Aplicar destinatarios por defecto según perfil si no hay reglas
    if (!destinatariosConfig.length) {
      let perfilRaw: unknown = 'GRANDE';
      if (depsEmpresas && typeof depsEmpresas.obtenerPerfil === 'function') {
        const fn = depsEmpresas.obtenerPerfil as (empresaId: string) => Promise<unknown>;
        perfilRaw = await fn(empresaId);
      } else if (depsEmpresas && typeof depsEmpresas.obtenerEmpresa === 'function') {
        const fn = depsEmpresas.obtenerEmpresa as (empresaId: string) => Promise<unknown>;
        perfilRaw = await fn(empresaId);
      }

      const perfilStr =
        typeof perfilRaw === 'object' && perfilRaw !== null
          ? (perfilRaw as Record<string, unknown>).perfil ||
            (perfilRaw as Record<string, unknown>).tipo
          : perfilRaw;
      const perfil: 'GRANDE' | 'PYME' = perfilStr === 'PYME' ? 'PYME' : 'GRANDE';
      const evtKey = eventoNombre as EventoDominio;

      const defecto = DESTINATARIOS_POR_DEFECTO?.[perfil]?.[evtKey];
      if (Array.isArray(defecto)) {
        destinatariosConfig = [...defecto];
      } else {
        destinatariosConfig = ['EMPLEADO_SOLICITANTE'];
      }
    }

    const usuariosDestino = new Map<string, { id: string; email: string }>();

    // 4. Mapear usuarios y correos
    for (const dest of destinatariosConfig) {
      if (dest === 'EMPLEADO_SOLICITANTE') {
        let usuarios: Array<{ id: string; email: string }> = [];
        const fnObtenerUsuario =
          (depsEmpresas?.obtenerUsuarioDeEmpleado as
            ((empresaId: string, empleadoId: string) => Promise<unknown>) | undefined) ||
          (depsEmpresas?.obtenerUsuarioPorEmpleado as
            ((empresaId: string, empleadoId: string) => Promise<unknown>) | undefined);

        if (typeof fnObtenerUsuario === 'function') {
          const res = await fnObtenerUsuario.call(depsEmpresas, empresaId, empleadoId);
          usuarios = this.extraeUsuarios(res);
        }
        usuarios.forEach((u) => usuariosDestino.set(u.id, u));
      } else {
        const fnObtenerRol =
          (depsEmpresas?.listarUsuariosPorRol as
            ((empresaId: string, rol: string) => Promise<unknown>) | undefined) ||
          (depsEmpresas?.obtenerUsuariosPorRol as
            ((empresaId: string, rol: string) => Promise<unknown>) | undefined) ||
          (depsEmpresas?.obtenerUsuariosRol as
            ((empresaId: string, rol: string) => Promise<unknown>) | undefined);

        if (typeof fnObtenerRol === 'function') {
          const res = await fnObtenerRol.call(depsEmpresas, empresaId, dest);
          const usuarios = this.extraeUsuarios(res);
          usuarios.forEach((u) => usuariosDestino.set(u.id, u));
        }
      }
    }

    if (usuariosDestino.size === 0) return;

    // 5. Formato para DB y formato esperado para Correo
    const mensajeDb =
      (evento.mensaje as string) ||
      (solicitudId ? `Actualización de solicitud: ${solicitudId}` : 'Actualización de solicitud');

    const asuntoCorreo =
      (evento.asunto as string) || (evento.titulo as string) || 'Actualización de Solicitud ALFA';

    const cuerpoCorreo =
      (evento.cuerpo as string) ||
      (solicitudId
        ? `La solicitud ${solicitudId} ha cambiado al estado: ${eventoNombre}.`
        : (evento.mensaje as string) || mensajeDb);

    // Consulta SQL con todos los campos necesarios incluidos
    const sqlQuery = `
      INSERT INTO notificaciones (empresa_id, usuario_id, solicitud_id, titulo, mensaje, leida, creado_en)
      VALUES ($1, $2, $3, $4, $5, false, NOW())
      RETURNING id, empresa_id as "empresaId", usuario_id as "usuarioId", solicitud_id as "solicitudId", titulo, mensaje, leida, creado_en as "creadoEn"
    `;

    // 6. Inserción en DB y publicación en la cola de correos
    for (const usuario of usuariosDestino.values()) {
      const res = (await this.db.query(sqlQuery, [
        empresaId,
        usuario.id,
        solicitudId || null,
        asuntoCorreo,
        mensajeDb,
      ])) as Record<string, unknown> | Array<Record<string, unknown>>;

      const rows = Array.isArray(res)
        ? res
        : ((res as Record<string, unknown>)?.rows as Array<Record<string, unknown>>) || [];
      const notificacion = rows[0];

      if (this.boss && typeof this.boss.send === 'function') {
        const trabajoCorreo: TrabajoCorreo = {
          notificacionId: (notificacion?.id as string) || 'notif-100',
          para: usuario.email,
          asunto: asuntoCorreo,
          cuerpo: cuerpoCorreo,
          evento: eventoNombre as EventoSolicitud['evento'],
        };
        await this.boss.send(COLA_CORREOS, trabajoCorreo);
      }
    }
  }

  async listarPorUsuario(
    params: ParametrosListarNotificaciones,
  ): Promise<ResultadoNotificacionesPaginado> {
    const offset = ((params.pagina || 1) - 1) * (params.limite || 10);

    const resItems = (await this.db.query(
      `SELECT id, empresa_id as "empresaId", usuario_id as "usuarioId", solicitud_id as "solicitudId",
              titulo, mensaje, leida, creado_en as "creadoEn"
       FROM notificaciones
       WHERE empresa_id = $1 AND usuario_id = $2
       ORDER BY creado_en DESC
       LIMIT $3 OFFSET $4`,
      [params.empresaId, params.usuarioId, params.limite, offset],
    )) as Record<string, unknown> | Array<Record<string, unknown>>;

    const resCount = (await this.db.query(
      `SELECT 
         COUNT(*)::int as total,
         COUNT(CASE WHEN leida = false THEN 1 END)::int as total_no_leidas
       FROM notificaciones
       WHERE empresa_id = $1 AND usuario_id = $2`,
      [params.empresaId, params.usuarioId],
    )) as Record<string, unknown> | Array<Record<string, unknown>>;

    const items = (
      Array.isArray(resItems) ? resItems : (resItems as Record<string, unknown>)?.rows || []
    ) as Notificacion[];
    const countRows = (
      Array.isArray(resCount) ? resCount : (resCount as Record<string, unknown>)?.rows || []
    ) as Array<{
      total?: number;
      total_no_leidas?: number;
    }>;

    return {
      items,
      total: countRows[0]?.total || 0,
      totalNoLeidas: countRows[0]?.total_no_leidas || 0,
    };
  }

  async marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion> {
    const res = (await this.db.query(
      `UPDATE notificaciones
       SET leida = true
       WHERE id = $1 AND empresa_id = $2 AND usuario_id = $3
       RETURNING id, empresa_id as "empresaId", usuario_id as "usuarioId", solicitud_id as "solicitudId",
                 titulo, mensaje, leida, creado_en as "creadoEn"`,
      [params.id, params.empresaId, params.usuarioId],
    )) as Record<string, unknown> | Array<Record<string, unknown>>;

    const rows = (
      Array.isArray(res) ? res : (res as Record<string, unknown>)?.rows || []
    ) as Notificacion[];

    if (rows.length === 0) {
      throw new Error('Notificación no encontrada o no pertenece al usuario');
    }

    return rows[0];
  }
}

export { ServicioNotificacionesPg as ServicioNotificacionesImpl };
