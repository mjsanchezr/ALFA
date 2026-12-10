/**
 * Notificaciones internas y por correo generadas por los eventos de las solicitudes (CU-04).
 * Capa de servicios con sus consultas SQL. Se suscribe al bus de eventos; por cada evento
 * decide a quién avisar (reglas de la empresa), redacta el texto y crea el aviso de bandeja y
 * el correo en cola. El envío del correo lo hace después el worker (`procesador-correos.ts`).
 *
 * Diagramas: componentes (33), notificaciones/servicios (src > modules > notificaciones) y Worker
 *   de correos (32); clases (21), cajas «type» DependenciasDeAvisos, «utility»
 *   servicio-notificaciones-pg, Receptor, «control» ServicioNotificacionesPg.
 */
import {
  CANALES_NOTIFICACION,
  DESTINATARIOS_POR_DEFECTO,
  EVENTOS_DOMINIO,
  type CanalNotificacion,
  type Destinatario,
  type Empleado,
  type Empresa,
  type EventoSolicitud,
  type SolicitudDeAnticipo,
  type Usuario,
} from '@alfa/shared';
import type { Pool } from 'pg';
import type { Dependencias } from '../../../dependencias';
import type { BusDeEventos } from '../../../shared/eventos/bus';
import type { ServicioNotificaciones } from '../contrato';
import type { EncoladorCorreos } from './encolador-correos';
import { construirMensaje } from '../dominio/mensajes';

/**
 * Lo que CU-04 necesita de los demás módulos, siempre por sus contratos.
 *
 * Diagramas: clases (21), caja «type» DependenciasDeAvisos, fila «Alias de tipo», columna
 *   «Notificaciones (CU-04)».
 */
type DependenciasDeAvisos = Pick<Dependencias, 'empresas' | 'solicitudes' | 'empleados'>;

/**
 * Un fallo al avisar nunca debe afectar la operación de CU-01 (RNF-10): solo se registra.
 *
 * Secuencia: [SOL-05.59] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   59 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.58 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166 (procesar)
 *   Después: SOL-05.60 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71 (conDegradacion)
 *   También es [SOL-06.24] «Descartar o cancelar la solicitud»; [SOL-07.36] «Aprobar o rechazar la
 *     solicitud»; [SOL-09.25] «Confirmar el pago».
 * Diagramas: clases (21), caja «utility» servicio-notificaciones-pg, fila «Funciones de apoyo»,
 *   columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
function registrar(mensaje: string, err?: unknown): void {
  if (process.env.NODE_ENV === 'test') return;
  console.error(`[notificaciones] ${mensaje}`, err ?? '');
}

/**
 * Intenta una consulta a otro módulo; si falla, el aviso sale sin ese dato.
 *
 * Secuencia: [SOL-05.60] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
 *   60 de 69.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-05.59 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52 (registrar)
 *   Después: SOL-05.61 backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78 (obtenerSolicitud)
 *   También es [SOL-06.25] «Descartar o cancelar la solicitud»; [SOL-07.37] «Aprobar o rechazar la
 *     solicitud»; [SOL-09.26] «Confirmar el pago».
 * Diagramas: clases (21), caja «utility» servicio-notificaciones-pg, fila «Funciones de apoyo»,
 *   columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src > modules >
 *   notificaciones) y Worker de correos (32).
 */
async function conDegradacion<T>(descripcion: string, consulta: () => Promise<T | null>) {
  try {
    return await consulta();
  } catch (err) {
    registrar(`no se pudo obtener ${descripcion}; el aviso saldrá sin ese dato`, err);
    return null;
  }
}

/** La bandeja se crea antes que el correo. */
const ORDEN_CANALES: readonly CanalNotificacion[] = ['APP', 'CORREO'];

/**
 * Un usuario que recibe el aviso, con los canales que le tocan y el texto que le corresponde.
 *
 * Diagramas: clases (21), caja Receptor, fila «Datos de entrada y salida (DTO)», columna
 *   «Notificaciones (CU-04)».
 */
interface Receptor {
  usuario: Usuario;
  /** Rol (o "empleado solicitante") con el que se redacta el texto. */
  destinatario: Destinatario;
  canales: Set<CanalNotificacion>;
}

/**
 * CU-04 sobre PostgreSQL (UC-04.1): cuando CU-01 publica un evento, crea el aviso en
 * la bandeja de cada destinatario y encola su correo. No bloquea ni hace fallar a quien
 * originó el evento (RNF-10).
 *
 * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
 *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src >
 *   modules > notificaciones) y Worker de correos (32).
 */
export class ServicioNotificacionesPg implements ServicioNotificaciones {
  /**
   * Recibe el pool de PostgreSQL, una función que entrega los servicios de empresas, solicitudes y
   * empleados y, de forma opcional, el encolador de correos.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/dependencias.ts:47 (crearDependencias)
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  constructor(
    private readonly db: Pool,
    private readonly deps: () => DependenciasDeAvisos,
    private readonly encolador?: EncoladorCorreos,
  ) {}

  /**
   * Suscribe un manejador por cada evento de dominio; un error al procesar se registra y no se propaga.
   *
   * Secuencia: [SOL-05.57] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   57 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.56 backend/src/shared/eventos/bus.ts:68 (publicar)
   *   Después: SOL-05.58 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166 (procesar)
   *   También es [SOL-06.21] «Descartar o cancelar la solicitud»; [SOL-07.33] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.22] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  registrarSuscriptores(bus: BusDeEventos): void {
    for (const tipo of EVENTOS_DOMINIO) {
      bus.suscribir(tipo, async (evento) => {
        try {
          await this.procesar(evento);
        } catch (err) {
          registrar(
            `no se pudo procesar ${evento.evento} de la solicitud ${evento.solicitudId}`,
            err,
          );
        }
      });
    }
  }

  /**
   * Atiende un evento: carga empresa, solicitud y empleado, resuelve destinatarios y les crea los avisos.
   *
   * Secuencia: [SOL-05.58] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   58 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 46.
   *   Antes:   SOL-05.57 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136 (registrarSuscriptores)
   *   Después: SOL-05.59 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52 (registrar)
   *   También es [SOL-06.22] «Descartar o cancelar la solicitud»; [SOL-07.34] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.23] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  private async procesar(e: EventoSolicitud): Promise<void> {
    const { empresas, solicitudes, empleados } = this.deps();

    const empresa = await empresas.obtenerEmpresa(e.empresaId);
    if (!empresa) {
      registrar(`la empresa ${e.empresaId} del evento ${e.evento} no existe; no se avisa a nadie`);
      return;
    }
    // Solicitud y empleado solo enriquecen el texto: si CU-01 no responde, el aviso sale igual sin esos datos.
    const solicitud = await conDegradacion('la solicitud', () =>
      solicitudes.obtenerSolicitud(e.empresaId, e.solicitudId),
    );
    const empleado = await conDegradacion('el empleado', () =>
      empleados.obtenerEmpleado(e.empresaId, e.empleadoId),
    );

    const receptores = await this.resolverReceptores(e, empresa);
    for (const receptor of receptores) {
      await this.avisar(e, empresa, solicitud, empleado, receptor);
    }
  }

  /**
   * Reglas de la empresa → usuarios activos, cada uno con sus canales sin repetir.
   *
   * Secuencia: [SOL-05.62] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   62 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.61 backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78 (obtenerSolicitud)
   *   Después: SOL-05.63 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266 (avisar)
   *   También es [SOL-06.28] «Descartar o cancelar la solicitud»; [SOL-07.39] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.29] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  private async resolverReceptores(e: EventoSolicitud, empresa: Empresa): Promise<Receptor[]> {
    const { empresas } = this.deps();
    const reglas = await empresas.listarReglas(e.empresaId, e.evento);

    // Qué canales (APP, CORREO) le tocan a cada rol según las reglas de la empresa.
    const canalesPorDestinatario = new Map<Destinatario, Set<CanalNotificacion>>();
    if (reglas.length > 0) {
      for (const r of reglas) {
        const canales = canalesPorDestinatario.get(r.rolDestinatario) ?? new Set();
        canales.add(r.canal);
        canalesPorDestinatario.set(r.rolDestinatario, canales);
      }
    } else {
      // Empresa sin reglas guardadas: valen los destinatarios por defecto de su perfil (RN-10).
      for (const d of DESTINATARIOS_POR_DEFECTO[empresa.perfil][e.evento]) {
        canalesPorDestinatario.set(d, new Set(CANALES_NOTIFICACION));
      }
    }

    // Se agrupa por usuario: quien tenga varios roles recibe un solo aviso por canal.
    const receptores = new Map<string, Receptor>();
    for (const [destinatario, canales] of canalesPorDestinatario) {
      let usuarios: Usuario[] = [];
      try {
        if (destinatario === 'EMPLEADO_SOLICITANTE') {
          const u = await empresas.obtenerUsuarioDeEmpleado(e.empresaId, e.empleadoId);
          usuarios = u ? [u] : [];
        } else {
          usuarios = await empresas.listarUsuariosPorRol(e.empresaId, destinatario);
        }
      } catch (err) {
        // Un rol que no se puede resolver no impide avisar a los demás.
        registrar(`no se pudo resolver a ${destinatario} para ${e.evento}`, err);
        continue;
      }
      // Solo los usuarios activos reciben avisos.
      for (const usuario of usuarios.filter((u) => u.activo)) {
        const existente = receptores.get(usuario.id);
        if (!existente) {
          receptores.set(usuario.id, { usuario, destinatario, canales: new Set(canales) });
          continue;
        }
        for (const c of canales) existente.canales.add(c);
        // Si el mismo usuario es también el solicitante, se le habla como solicitante.
        if (destinatario === 'EMPLEADO_SOLICITANTE') existente.destinatario = destinatario;
      }
    }
    return [...receptores.values()];
  }

  /**
   * Crea los avisos de un usuario. Lo que falle aquí no afecta a los demás destinatarios.
   *
   * Secuencia: [SOL-05.63] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   63 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.62 backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202 (resolverReceptores)
   *   Después: SOL-05.64 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135 (recalcularSaldo)
   *   También es [SOL-06.29] «Descartar o cancelar la solicitud»; [SOL-07.40] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.30] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  private async avisar(
    e: EventoSolicitud,
    empresa: Empresa,
    solicitud: SolicitudDeAnticipo | null,
    empleado: Empleado | null,
    receptor: Receptor,
  ): Promise<void> {
    const { titulo, mensaje } = construirMensaje({
      evento: e.evento,
      destinatario: receptor.destinatario,
      perfil: empresa.perfil,
      moneda: empresa.moneda,
      nombreEmpleado: empleado?.nombre,
      montoSolicitado: solicitud?.montoSolicitado,
      montoAprobable: solicitud?.montoAprobable,
      motivo: e.motivo ?? solicitud?.motivoRechazo,
    });

    // La bandeja primero: es el respaldo si el correo falla (sección 6.4).
    for (const canal of ORDEN_CANALES) {
      if (!receptor.canales.has(canal)) continue;
      try {
        const id = await this.insertar(e, receptor.usuario, canal, titulo, mensaje);
        if (id && canal === 'CORREO') await this.encolar(id, e, receptor.usuario, titulo, mensaje);
      } catch (err) {
        registrar(
          `no se pudo crear el aviso ${canal} de ${e.evento} para ${receptor.usuario.id}`,
          err,
        );
      }
    }
  }

  /**
   * Inserta el aviso salvo que ya exista uno igual (idempotencia: publicar dos veces el
   * mismo evento no duplica). Devuelve el id, o null si ya existía.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266 (avisar)
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  private async insertar(
    e: EventoSolicitud,
    usuario: Usuario,
    canal: CanalNotificacion,
    titulo: string,
    mensaje: string,
  ): Promise<string | null> {
    // El INSERT ... SELECT ... WHERE NOT EXISTS evita duplicados: devuelve el id nuevo, o nada si ya había uno igual.
    // Los avisos de bandeja (APP) nacen ENVIADO; los de correo nacen PENDIENTE hasta que el worker los envíe.
    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO notificacion
         (empresa_id, usuario_id, solicitud_id, evento, canal, titulo, mensaje, estado_envio, fecha_envio)
       SELECT $1::uuid, $2::uuid, $3::uuid, $4::evento_dominio, $5::canal_notificacion, $6, $7,
              CASE WHEN $5::canal_notificacion = 'APP' THEN 'ENVIADO' ELSE 'PENDIENTE' END::estado_envio,
              CASE WHEN $5::canal_notificacion = 'APP' THEN now() END
        WHERE NOT EXISTS (
          SELECT 1 FROM notificacion
           WHERE usuario_id = $2::uuid
             AND solicitud_id IS NOT DISTINCT FROM $3::uuid
             AND evento = $4::evento_dominio
             AND canal = $5::canal_notificacion)
       RETURNING id`,
      [e.empresaId, usuario.id, e.solicitudId, e.evento, canal, titulo, mensaje],
    );
    return rows[0]?.id ?? null;
  }

  /**
   * Deja el correo en la cola. Si no se puede, la fila queda FALLIDA (no PENDIENTE para
   * siempre) y el aviso de la bandeja sigue visible. Sin encolador configurado queda PENDIENTE.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266 (avisar)
   *   Después: backend/src/modules/notificaciones/servicios/encolador-correos.ts:164 (encolar)
   *   Después: backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52 (registrar)
   * Diagramas: clases (21), caja «control» ServicioNotificacionesPg, fila «Implementaciones de los
   *   contratos», columna «Notificaciones (CU-04)»; componentes (33), notificaciones/servicios (src
   *   > modules > notificaciones) y Worker de correos (32).
   */
  private async encolar(
    notificacionId: string,
    e: EventoSolicitud,
    usuario: Usuario,
    titulo: string,
    mensaje: string,
  ): Promise<void> {
    if (!this.encolador) return;
    try {
      await this.encolador.encolar({
        notificacionId,
        para: usuario.email,
        asunto: titulo,
        cuerpo: mensaje,
        evento: e.evento,
      });
    } catch (err) {
      registrar(`no se pudo encolar el correo ${notificacionId}`, err);
      await this.db
        .query(`UPDATE notificacion SET estado_envio = 'FALLIDO' WHERE id = $1`, [notificacionId])
        .catch((errBd) =>
          registrar(`no se pudo marcar como fallido el correo ${notificacionId}`, errBd),
        );
    }
  }
}
