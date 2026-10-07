import type { CanalNotificacion, EstadoEnvio, EventoDominio } from '@alfa/shared';
import type { BusDeEventos } from '../../shared/eventos/bus';

/** Nombre de la cola de pg-boss donde se encolan los correos (RF-NOT-06). */
export const COLA_CORREOS = 'correos';

/** Trabajo que CU-04 encola para que el worker envíe el correo fuera de la petición. */
export interface TrabajoCorreo {
  notificacionId: string;
  para: string;
  asunto: string;
  cuerpo: string;
  evento: EventoDominio;
}

/**
 * Notificación tal como la devuelve la API (coincide con el esquema
 * `Notificacion` de docs/api/openapi.yaml y con `Notificacion` de @alfa/shared).
 */
export interface Notificacion {
  id: string;
  usuarioId: string;
  solicitudId: string | null;
  evento: EventoDominio;
  canal: CanalNotificacion;
  titulo: string;
  mensaje: string;
  estadoEnvio: EstadoEnvio;
  leida: boolean;
  fechaCreacion: string;
}

export interface ParametrosListarNotificaciones {
  empresaId: string;
  usuarioId: string;
  pagina: number;
  tamanoPagina: number;
  offset: number;
  /** Filtro opcional por estado de lectura (RF-NOT-05). */
  leida?: boolean;
}

export interface ResultadoNotificaciones {
  datos: Notificacion[];
  total: number;
  /** Total de avisos no leídos del usuario, para el contador de la bandeja. */
  noLeidas: number;
}

export interface ParametrosMarcarLeida {
  id: string;
  empresaId: string;
  usuarioId: string;
}

/**
 * Contrato de CU-04 Notificaciones + reportes.
 * Responsable: José Berroterán.
 * CU-04 no expone métodos a CU-01: se suscribe a sus eventos en el bus.
 */
export interface ServicioNotificaciones {
  /** Registra los manejadores de los eventos de dominio en el bus (UC-04.1). */
  registrarSuscriptores(bus: BusDeEventos): void;

  /** Bandeja paginada del usuario, con el total de no leídos (RF-NOT-05). */
  listarPorUsuario(params: ParametrosListarNotificaciones): Promise<ResultadoNotificaciones>;

  /** Marca como leído un aviso de la bandeja del usuario. */
  marcarComoLeida(params: ParametrosMarcarLeida): Promise<Notificacion>;
}
