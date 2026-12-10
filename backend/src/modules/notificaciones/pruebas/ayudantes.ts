/**
 * Ayudantes compartidos de las pruebas de CU-04 Notificaciones: encolador falso, app armada con
 * el flujo real de solicitudes, siembra de reglas y lectura directa de la tabla `notificacion`.
 *
 * Qué prueba: shared/src/index.ts, backend/src/modules/notificaciones/index.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import { randomUUID } from 'node:crypto';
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
  type PerfilEmpresa,
} from '@alfa/shared';
import { ServicioNotificacionesPg, type EncoladorCorreos, type TrabajoCorreo } from '..';
import {
  appCu01,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
} from '../../../../tests/ayudantes-solicitudes';
import type { UsuarioPrueba } from '../../../../tests/ayudantes-bd';

/** Encolador falso: guarda lo encolado y puede fallar para algunos destinatarios. */
export class EncoladorFalso implements EncoladorCorreos {
  /** Correos que se "encolaron" en memoria; así las pruebas verifican qué se habría enviado sin pg-boss. */
  readonly encolados: TrabajoCorreo[] = [];
  /** Correos de destinatarios para los que el encolado falla. */
  readonly fallarPara = new Set<string>();
  /** Si es true, todo encolado falla (simula la cola caída). */
  fallarSiempre = false;

  async encolar(trabajo: TrabajoCorreo): Promise<void> {
    if (this.fallarSiempre || this.fallarPara.has(trabajo.para)) {
      throw new Error('la cola de correos no responde');
    }
    this.encolados.push(trabajo);
  }

  /** Correos encolados con destino al usuario indicado. */
  para(usuario: UsuarioPrueba): TrabajoCorreo[] {
    return this.encolados.filter((t) => t.para === usuario.email);
  }
}

/**
 * La app de CU-01 (flujo real de solicitudes) con `ServicioNotificacionesPg` enganchado
 * a su bus y un encolador falso.
 */
export function appCu04(pool: Pool) {
  const ctx = appCu01(pool);
  const encolador = new EncoladorFalso();
  const servicio = new ServicioNotificacionesPg(pool, () => ctx.deps, encolador);
  servicio.registrarSuscriptores(ctx.deps.bus);
  return { ...ctx, encolador, servicio };
}

/** Forma de la app de pruebas devuelta por `appCu04`. */
export type AppCu04 = ReturnType<typeof appCu04>;

/** Reglas que CU-02 crea al registrar una empresa: los destinatarios por defecto, por ambos canales. */
export async function sembrarReglas(
  pool: Pool,
  empresaId: string,
  perfil: PerfilEmpresa,
): Promise<void> {
  for (const evento of EVENTOS_DOMINIO) {
    for (const rol of DESTINATARIOS_POR_DEFECTO[perfil][evento]) {
      for (const canal of CANALES_NOTIFICACION) {
        await pool.query(
          `INSERT INTO regla_notificacion (empresa_id, evento, rol_destinatario, canal)
           VALUES ($1, $2, $3, $4)`,
          [empresaId, evento, rol, canal],
        );
      }
    }
  }
}

/** Borra las reglas de un evento y deja solo las indicadas (simula que RRHH las personalizó). */
export async function reemplazarReglas(
  pool: Pool,
  empresaId: string,
  evento: EventoDominio,
  reglas: { rol: Destinatario; canal: CanalNotificacion }[],
): Promise<void> {
  await pool.query(`DELETE FROM regla_notificacion WHERE empresa_id = $1 AND evento = $2`, [
    empresaId,
    evento,
  ]);
  for (const r of reglas) {
    await pool.query(
      `INSERT INTO regla_notificacion (empresa_id, evento, rol_destinatario, canal)
       VALUES ($1, $2, $3, $4)`,
      [empresaId, evento, r.rol, r.canal],
    );
  }
}

/** Fila de `notificacion` tal como queda en la base, para comprobar estado, canal y fechas. */
export interface AvisoEnBd {
  id: string;
  empresa_id: string;
  usuario_id: string;
  solicitud_id: string | null;
  evento: EventoDominio;
  canal: CanalNotificacion;
  titulo: string;
  mensaje: string;
  estado_envio: EstadoEnvio;
  leida: boolean;
  fecha_envio: Date | null;
}

/** Filas de `notificacion` de una solicitud (opcionalmente de un evento), tal como están en la base. */
export async function avisosDeSolicitud(
  pool: Pool,
  solicitudId: string,
  evento?: EventoDominio,
): Promise<AvisoEnBd[]> {
  const { rows } = await pool.query<AvisoEnBd>(
    `SELECT id, empresa_id, usuario_id, solicitud_id, evento, canal, titulo, mensaje, estado_envio, leida, fecha_envio
       FROM notificacion
      WHERE solicitud_id = $1 AND ($2::evento_dominio IS NULL OR evento = $2::evento_dominio)
      ORDER BY usuario_id, canal`,
    [solicitudId, evento ?? null],
  );
  return rows;
}

/** Quiénes recibieron aviso y por qué canales, para comparar de un vistazo. */
export function resumenDeAvisos(avisos: AvisoEnBd[], usuarios: Record<string, UsuarioPrueba>) {
  const nombre = (id: string) =>
    Object.entries(usuarios).find(([, u]) => u.id === id)?.[0] ?? `desconocido:${id}`;
  return avisos.map((a) => `${nombre(a.usuario_id)}:${a.canal}`).sort();
}

/** Una solicitud enviada (en revisión) de un empleado nuevo, lista para seguir su ciclo. */
export async function solicitudNueva(ctx: AppCu04, pool: Pool, empresaId: string, tipoId: string) {
  const usuario = await nuevoEmpleado(pool, empresaId);
  const cliente = ctx.como(usuario);
  const enviada = await solicitudEnviada(cliente, tipoId, '900.00');
  if (enviada.status !== 200) throw new Error(`no se pudo enviar: ${JSON.stringify(enviada.body)}`);
  return { usuario, cliente, id: enviada.body.id as string, solicitud: enviada.body };
}

/** Empresa con sus reglas por defecto sembradas, como las deja CU-02. */
export async function empresaConReglas(pool: Pool, perfil: PerfilEmpresa) {
  const empresa = await prepararEmpresa(pool, perfil);
  await sembrarReglas(pool, empresa.id, perfil);
  return empresa;
}

/** Arma un evento de solicitud como lo publicaría CU-01, para disparar el servicio sin pasar por la API. */
export function eventoDe(
  empresaId: string,
  solicitudId: string,
  empleadoId: string,
  evento: EventoDominio,
  motivo?: string,
): EventoSolicitud {
  return {
    evento,
    empresaId,
    solicitudId,
    empleadoId,
    motivo,
    ocurridoEn: new Date().toISOString(),
  };
}

/** Inserta un aviso directamente en la base (para probar la bandeja sin pasar por CU-01). */
export async function insertarAviso(
  pool: Pool,
  datos: {
    empresaId: string;
    usuarioId: string;
    canal?: CanalNotificacion;
    leida?: boolean;
    titulo?: string;
    evento?: EventoDominio;
    solicitudId?: string | null;
    fechaCreacion?: string;
  },
): Promise<string> {
  const canal = datos.canal ?? 'APP';
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO notificacion (empresa_id, usuario_id, solicitud_id, evento, canal, titulo, mensaje,
                               estado_envio, leida, fecha_creacion, fecha_envio)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::estado_envio, $9, COALESCE($10::timestamptz, now()),
             CASE WHEN $8::estado_envio = 'ENVIADO' THEN now() END)
     RETURNING id`,
    [
      datos.empresaId,
      datos.usuarioId,
      datos.solicitudId ?? null,
      datos.evento ?? 'solicitud_en_revision',
      canal,
      datos.titulo ?? `Aviso ${randomUUID().slice(0, 6)}`,
      'Texto del aviso de prueba.',
      canal === 'APP' ? 'ENVIADO' : 'PENDIENTE',
      datos.leida ?? false,
      datos.fechaCreacion ?? null,
    ],
  );
  return rows[0].id;
}
