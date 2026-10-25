import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  CODIGOS_TIPO_ANTICIPO,
  ESTADOS_SOLICITUD,
  ETIQUETA_CAUSAL,
  ETIQUETA_ESTADO,
  SOPORTES_GENERADOS,
  buscarTransicion,
  type AccionSolicitud,
  type CanalPago,
  type CausalPrestaciones,
  type CodigoTipoAnticipo,
  type Empleado,
  type EstadoSolicitud,
  type EventoDominio,
  type Paginado,
  type ResumenEmpleado,
  type SaldoDisponible,
  type SolicitudConVistaPrevia,
  type SolicitudDeAnticipo,
  type TipoDeAnticipo,
  type TipoSoporte,
} from '@alfa/shared';
import type { Env } from '../../config/env';
import type { Dependencias } from '../../dependencias';
import { enTransaccion, type Consultor } from '../../shared/db/transaccion';
import { accesoDenegado, ErrorHttp, noEncontrado } from '../../shared/http/errores';
import { paginar, type Paginacion } from '../../shared/http/paginacion';
import type { UsuarioAutenticado } from '../../shared/middleware/autenticacion';
import type { AlmacenSoportes } from './almacen';
import { detectarMime, nombreSeguro } from './archivos';
import { sha256, type Cifrador } from './cifrado';
import { bloquearSaldo, montosDeEmpleado } from './consultas';
import {
  aInstruccion,
  aSolicitud,
  aSoporte,
  COLUMNAS_INSTRUCCION,
  COLUMNAS_SOLICITUD,
  COLUMNAS_SOPORTE,
  type FilaInstruccion,
  type FilaSolicitud,
  type FilaSoporte,
  type Soporte,
} from './filas';
import { aCentimos, aMonto, calcularAprobable } from './montos';
import { generarPlanilla } from './planilla';
import { generarConstancia } from './constancia';
import { aCsv, fechaCsv, montoCsv } from './csv';

/** Lo que necesitan las rutas y el servicio de CU-01. */
export interface ContextoSolicitudes {
  db: Pool;
  env: Env;
  deps: Dependencias;
  almacen: AlmacenSoportes;
  cifrador: Cifrador;
}

export interface FiltrosSolicitudes {
  estado?: EstadoSolicitud;
  tipoId?: string;
  empleadoId?: string;
  desde?: string;
  hasta?: string;
}

/**
 * Historia «Consultar solicitudes» (Brief v1.1): cantidades y montos por estado y por tipo, con
 * los mismos filtros de la lista. Reemplaza al antiguo «dashboard» de reportes.
 */
export interface TotalesSolicitudes {
  porEstado: { estado: EstadoSolicitud; cantidad: number; monto: string }[];
  porTipo: { codigo: CodigoTipoAnticipo; cantidad: number; monto: string }[];
  tiempos: TiemposSolicitudes;
}

/**
 * Tiempos del recorrido, en horas, para las solicitudes que cumplen los filtros. Es el
 * indicador que ALFA muestra frente a las «más de dos semanas» del trámite en papel.
 */
export interface TiemposSolicitudes {
  /** Promedio de horas entre el envío y la decisión de RRHH (null si no hay decididas). */
  respuestaHoras: number | null;
  /** Promedio de horas entre la aprobación y el registro del pago. */
  pagoHoras: number | null;
  /** Promedio de horas entre el envío y el pago. */
  totalHoras: number | null;
  decididas: number;
  decididasEn48h: number;
  /** En revisión ahora mismo. */
  pendientes: number;
  /** En revisión desde hace más de 48 horas: lo que RRHH debería mirar primero. */
  pendientesMasDe48h: number;
}

/** Límite de filas de una exportación: cabe en Excel y en memoria sin problemas. */
export const MAXIMO_EXPORTACION = 5000;

export interface DatosBorrador {
  tipoId: string;
  causal: string;
  montoSolicitado: string;
}

export type Decision =
  { decision: 'APROBAR'; canalPago: CanalPago } | { decision: 'RECHAZAR'; motivo: string };

export type ConfirmacionPago =
  | { resultado: 'PAGADO'; referenciaPago: string; fechaPago: string }
  | { resultado: 'INCIDENCIA'; incidencia: string };

export interface ArchivoSubido {
  nombre: string;
  contenido: Buffer;
}

export interface SoporteDescargado {
  nombre: string;
  mime: string;
  contenido: Buffer;
}

export type DetalleSolicitud = SolicitudDeAnticipo & {
  soportes: Soporte[];
  instruccionPago: ReturnType<typeof aInstruccion> | null;
};

/** Tipos que el empleado adjunta; la planilla la genera ALFA (RN-07). */
const SOPORTES_ADJUNTABLES: readonly TipoSoporte[] = ['PRESUPUESTO', 'FACTURA', 'RECIBO'];

/** En el MVP solo existe el anticipo de prestaciones; los demás tipos llegan en entregas siguientes. */
const TIPOS_DEL_MVP = new Set(['PRESTACIONES']);

const reglaDeNegocio = (codigo: string, mensaje: string, detalles?: unknown) =>
  new ErrorHttp(422, codigo, mensaje, detalles);

const transicionInvalida = (estado: EstadoSolicitud, accion: string) =>
  new ErrorHttp(
    409,
    'TRANSICION_INVALIDA',
    `No se puede ${accion} una solicitud en estado ${estado}`,
  );

/** Lo que pasó en una operación: la auditoría va en la transacción; el resto, después del COMMIT. */
interface Efectos {
  auditoria: { accion: string; detalle: Record<string, unknown> }[];
  evento?: { tipo: EventoDominio; motivo?: string };
  recalcularSaldo?: boolean;
}

/**
 * CU-01 Gestión de solicitudes de anticipo. Responsable: Mario Sánchez.
 *
 * Reglas que aplica: RN-03 a RN-09, la máquina de estados de `shared/src/estados.ts`
 * y el aislamiento por empresa (RN-13) en cada consulta.
 */
export class ServicioGestionSolicitudes {
  constructor(private readonly ctx: ContextoSolicitudes) {}

  // -------------------------------------------------------------------------
  // Consultas
  // -------------------------------------------------------------------------

  async listar(
    usuario: UsuarioAutenticado,
    filtros: FiltrosSolicitudes,
    p: Paginacion & { offset: number },
  ): Promise<Paginado<SolicitudDeAnticipo>> {
    const empresaId = this.empresaDe(usuario);
    const condiciones = ['s.empresa_id = $1'];
    const params: unknown[] = [empresaId];
    const agregar = (condicion: string, valor: unknown) => {
      params.push(valor);
      condiciones.push(condicion.replace('?', `$${params.length}`));
    };

    // El empleado solo ve sus propias solicitudes (RF-SOL-09).
    if (usuario.rol === 'EMPLEADO') agregar('s.empleado_id = ?', this.empleadoDe(usuario));
    else if (filtros.empleadoId) agregar('s.empleado_id = ?', filtros.empleadoId);
    if (filtros.estado) agregar('s.estado = ?', filtros.estado);
    if (filtros.tipoId) agregar('s.tipo_id = ?', filtros.tipoId);
    // Las fechas del filtro son días de Caracas, no de la zona de la sesión de la base de datos.
    const diaCreacion = `(s.fecha_creacion AT TIME ZONE '${ZONA_CARACAS}')::date`;
    if (filtros.desde) agregar(`${diaCreacion} >= ?::date`, filtros.desde);
    if (filtros.hasta) agregar(`${diaCreacion} <= ?::date`, filtros.hasta);

    params.push(p.tamanoPagina, p.offset);
    const { rows } = await this.ctx.db.query<FilaSolicitud & { total: string }>(
      `SELECT ${COLUMNAS_SOLICITUD}, count(*) OVER () AS total
         FROM solicitud_anticipo s
        WHERE ${condiciones.join(' AND ')}
        ORDER BY s.fecha_creacion DESC, s.id
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const solicitudes = rows.map(aSolicitud);
    if (usuario.rol !== 'EMPLEADO') {
      const resumenes = await this.resumenesDeEmpleados(
        empresaId,
        solicitudes.map((s) => s.empleadoId),
      );
      for (const s of solicitudes) s.empleado = resumenes.get(s.empleadoId) ?? null;
    }
    return paginar(solicitudes, Number(rows[0]?.total ?? 0), p);
  }

  /** Totales por estado y por tipo de la empresa, con los filtros de la lista (sin paginar). */
  /** Condiciones SQL y parámetros de los filtros de la lista, sobre el alias `s`. */
  private condicionesDe(usuario: UsuarioAutenticado, filtros: FiltrosSolicitudes) {
    const empresaId = this.empresaDe(usuario);
    const condiciones = ['s.empresa_id = $1'];
    const params: unknown[] = [empresaId];
    const agregar = (condicion: string, valor: unknown) => {
      params.push(valor);
      condiciones.push(condicion.replace('?', `$${params.length}`));
    };
    if (usuario.rol === 'EMPLEADO') agregar('s.empleado_id = ?', this.empleadoDe(usuario));
    else if (filtros.empleadoId) agregar('s.empleado_id = ?', filtros.empleadoId);
    if (filtros.estado) agregar('s.estado = ?', filtros.estado);
    if (filtros.tipoId) agregar('s.tipo_id = ?', filtros.tipoId);
    const diaCreacion = `(s.fecha_creacion AT TIME ZONE '${ZONA_CARACAS}')::date`;
    if (filtros.desde) agregar(`${diaCreacion} >= ?::date`, filtros.desde);
    if (filtros.hasta) agregar(`${diaCreacion} <= ?::date`, filtros.hasta);
    return { empresaId, donde: condiciones.join(' AND '), params };
  }

  async totales(
    usuario: UsuarioAutenticado,
    filtros: FiltrosSolicitudes,
  ): Promise<TotalesSolicitudes> {
    const { empresaId, donde, params } = this.condicionesDe(usuario, filtros);

    // El monto se suma en PostgreSQL (NUMERIC) y se lee como texto: exacto al céntimo (RNF-08).
    const monto =
      'coalesce(sum(coalesce(s.monto_aprobable, s.monto_solicitado)), 0)::numeric(14,2)::text';
    const horas = (desde: string, hasta: string) =>
      `avg(EXTRACT(EPOCH FROM (s.${hasta} - s.${desde})) / 3600) FILTER (WHERE s.${desde} IS NOT NULL AND s.${hasta} IS NOT NULL)`;
    const [estados, tipos, tiempos] = await Promise.all([
      this.ctx.db.query<{ estado: EstadoSolicitud; cantidad: number; monto: string }>(
        `SELECT s.estado, count(*)::int AS cantidad, ${monto} AS monto
           FROM solicitud_anticipo s WHERE ${donde}
          GROUP BY s.estado`,
        params,
      ),
      this.ctx.db.query<{ tipo_id: string; cantidad: number; monto: string }>(
        `SELECT s.tipo_id, count(*)::int AS cantidad, ${monto} AS monto
           FROM solicitud_anticipo s WHERE ${donde}
          GROUP BY s.tipo_id`,
        params,
      ),
      this.ctx.db.query<{
        decididas: number;
        decididas_en_48h: number;
        pendientes: number;
        pendientes_mas_48h: number;
        respuesta_horas: string | null;
        pago_horas: string | null;
        total_horas: string | null;
      }>(
        `SELECT count(*) FILTER (WHERE s.fecha_decision IS NOT NULL)::int AS decididas,
                count(*) FILTER (WHERE s.fecha_decision IS NOT NULL AND s.fecha_envio IS NOT NULL
                                   AND s.fecha_decision - s.fecha_envio <= interval '48 hours')::int AS decididas_en_48h,
                count(*) FILTER (WHERE s.estado = 'EN_REVISION')::int AS pendientes,
                count(*) FILTER (WHERE s.estado = 'EN_REVISION' AND s.fecha_envio IS NOT NULL
                                   AND now() - s.fecha_envio > interval '48 hours')::int AS pendientes_mas_48h,
                ${horas('fecha_envio', 'fecha_decision')} AS respuesta_horas,
                ${horas('fecha_decision', 'fecha_pago')} AS pago_horas,
                ${horas('fecha_envio', 'fecha_pago')} AS total_horas
           FROM solicitud_anticipo s WHERE ${donde}`,
        params,
      ),
    ]);
    const t = tiempos.rows[0];
    const horasRedondeadas = (v: string | null) =>
      v === null ? null : Math.round(Number(v) * 10) / 10;

    // El código de cada tipo es dato de CU-02: se pide por su contrato.
    const porTipo: TotalesSolicitudes['porTipo'] = [];
    for (const fila of tipos.rows) {
      const tipo = await this.ctx.deps.empresas.obtenerTipoAnticipo(empresaId, fila.tipo_id);
      if (tipo) porTipo.push({ codigo: tipo.codigo, cantidad: fila.cantidad, monto: fila.monto });
    }
    const orden =
      <T>(lista: readonly T[]) =>
      (x: T) =>
        lista.indexOf(x);
    return {
      porEstado: estados.rows.sort(
        (a, b) => orden(ESTADOS_SOLICITUD)(a.estado) - orden(ESTADOS_SOLICITUD)(b.estado),
      ),
      porTipo: porTipo.sort(
        (a, b) => orden(CODIGOS_TIPO_ANTICIPO)(a.codigo) - orden(CODIGOS_TIPO_ANTICIPO)(b.codigo),
      ),
      tiempos: {
        respuestaHoras: horasRedondeadas(t.respuesta_horas),
        pagoHoras: horasRedondeadas(t.pago_horas),
        totalHoras: horasRedondeadas(t.total_horas),
        decididas: t.decididas,
        decididasEn48h: t.decididas_en_48h,
        pendientes: t.pendientes,
        pendientesMasDe48h: t.pendientes_mas_48h,
      },
    };
  }

  /**
   * Historia «Consultar solicitudes»: la lista completa que cumple los filtros, como CSV para
   * Excel (hasta MAXIMO_EXPORTACION filas). RRHH, Tesorería y Finanzas; queda en la auditoría.
   */
  async exportar(
    usuario: UsuarioAutenticado,
    filtros: FiltrosSolicitudes,
  ): Promise<{ nombre: string; contenido: string; filas: number }> {
    const { empresaId, donde, params } = this.condicionesDe(usuario, filtros);
    const { rows } = await this.ctx.db.query<
      FilaSolicitud & {
        canal: CanalPago | null;
        referencia_pago: string | null;
        fecha_confirmacion: string | null;
        incidencia: string | null;
      }
    >(
      `SELECT ${COLUMNAS_SOLICITUD}, i.canal, i.referencia_pago,
              i.fecha_confirmacion::text AS fecha_confirmacion, i.incidencia
         FROM solicitud_anticipo s
         LEFT JOIN instruccion_pago i ON i.solicitud_id = s.id
        WHERE ${donde}
        ORDER BY s.fecha_creacion DESC, s.id
        LIMIT ${MAXIMO_EXPORTACION}`,
      params,
    );
    const [tipos, empleados] = await Promise.all([
      this.ctx.deps.empresas.listarTiposAnticipo(empresaId),
      this.resumenesDeEmpleados(
        empresaId,
        rows.map((f) => f.empleado_id),
      ),
    ]);
    const nombreTipo = new Map(tipos.map((t) => [t.id, t.nombre]));
    const canal: Record<CanalPago, string> = {
      CONTABILIDAD: 'Contabilidad',
      FIDEICOMISO: 'Fideicomiso',
    };
    const filas = rows.map((f) => {
      const e = empleados.get(f.empleado_id);
      return [
        fechaCsv(f.fecha_creacion),
        e?.nombre ?? '',
        e?.cedula ?? '',
        e?.area ?? '',
        nombreTipo.get(f.tipo_id) ?? '',
        ETIQUETA_CAUSAL[f.causal as CausalPrestaciones] ?? f.causal,
        montoCsv(f.monto_solicitado),
        montoCsv(f.monto_aprobable),
        ETIQUETA_ESTADO[f.estado],
        fechaCsv(f.fecha_envio),
        fechaCsv(f.fecha_decision),
        fechaCsv(f.fecha_pago),
        f.canal ? canal[f.canal] : '',
        f.referencia_pago ?? '',
        f.fecha_confirmacion ? f.fecha_confirmacion.split('-').reverse().join('/') : '',
        f.motivo_rechazo ?? f.incidencia ?? '',
        f.id,
      ];
    });
    const contenido = aCsv([
      [
        'Fecha de creación',
        'Empleado',
        'Cédula',
        'Área',
        'Tipo de anticipo',
        'Causal',
        'Monto solicitado',
        'Monto aprobable',
        'Estado',
        'Fecha de envío',
        'Fecha de decisión',
        'Fecha de pago',
        'Canal de pago',
        'Referencia de pago',
        'Fecha del pago (Tesorería)',
        'Motivo de rechazo o incidencia',
        'Id',
      ],
      ...filas,
    ]);
    await this.ctx.deps.empresas.registrarAuditoria({
      empresaId,
      usuarioId: usuario.id,
      accion: 'EXPORTACION_SOLICITUDES',
      entidad: 'solicitud_anticipo',
      detalle: { filtros: { ...filtros }, filas: filas.length },
    });
    return { nombre: `solicitudes-${hoyEnCaracas()}.csv`, contenido, filas: filas.length };
  }

  /**
   * Constancia en PDF de un anticipo pagado: para el trabajador y para respaldar el descuento
   * en su liquidación (Art. 144 LOTTT). La pueden descargar el dueño, RRHH, Tesorería y
   * Finanzas de la empresa; cada descarga se audita.
   */
  async constancia(usuario: UsuarioAutenticado, id: string): Promise<SoporteDescargado> {
    const solicitud = await this.cargar(this.ctx.db, usuario, id);
    if (solicitud.estado !== 'PAGADA') {
      throw new ErrorHttp(
        409,
        'CONSTANCIA_NO_DISPONIBLE',
        'La constancia se emite cuando el anticipo está pagado',
      );
    }
    const [instruccion, empresa, tipo, empleado] = await Promise.all([
      this.ctx.db.query<FilaInstruccion>(
        `SELECT ${COLUMNAS_INSTRUCCION} FROM instruccion_pago WHERE solicitud_id = $1`,
        [solicitud.id],
      ),
      this.ctx.deps.empresas.obtenerEmpresa(solicitud.empresa_id),
      this.ctx.deps.empresas.obtenerTipoAnticipo(solicitud.empresa_id, solicitud.tipo_id),
      this.ctx.deps.empleados
        .obtenerEmpleado(solicitud.empresa_id, solicitud.empleado_id)
        .catch(() => null),
    ]);
    const pago = instruccion.rows[0];
    if (!pago?.referencia_pago) throw noEncontrado('El pago no tiene referencia registrada');
    const contenido = await generarConstancia({
      solicitudId: solicitud.id,
      empresa: { nombre: empresa?.nombre ?? '', rif: empresa?.rif ?? '' },
      empleado: empleado
        ? {
            nombre: empleado.nombre,
            cedula: empleado.cedula,
            area: empleado.area,
            cargo: empleado.cargo,
          }
        : null,
      tipo: { nombre: tipo?.nombre ?? 'Anticipo', baseLegal: tipo?.baseLegal ?? null },
      causal: solicitud.causal,
      montoSolicitado: solicitud.monto_solicitado,
      montoPagado: pago.monto,
      moneda: empresa?.moneda ?? 'VES',
      canal: pago.canal,
      referenciaPago: pago.referencia_pago,
      fechaEnvio: solicitud.fecha_envio,
      fechaDecision: solicitud.fecha_decision,
      fechaPago: solicitud.fecha_pago,
      fechaConfirmacion: pago.fecha_confirmacion,
      emitida: new Date(),
    });
    await this.ctx.deps.empresas.registrarAuditoria({
      empresaId: solicitud.empresa_id,
      usuarioId: usuario.id,
      accion: 'DESCARGA_CONSTANCIA',
      entidad: 'solicitud_anticipo',
      entidadId: solicitud.id,
    });
    return {
      nombre: `constancia-anticipo-${solicitud.id.slice(0, 8)}.pdf`,
      mime: 'application/pdf',
      contenido,
    };
  }

  async obtener(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const fila = await this.cargar(this.ctx.db, usuario, id);
    return this.detalle(this.ctx.db, fila);
  }

  // -------------------------------------------------------------------------
  // Borrador (UC-01.1 pasos 1 y 2)
  // -------------------------------------------------------------------------

  /** Crea la solicitud en BORRADOR y devuelve el saldo y el monto aprobable (RF-SOL-01, RF-SOL-02). */
  async crear(usuario: UsuarioAutenticado, datos: DatosBorrador): Promise<SolicitudConVistaPrevia> {
    const empresaId = this.empresaDe(usuario);
    const empleadoId = this.empleadoDe(usuario);
    await this.exigirConsentimiento(usuario);
    const tipo = await this.tipoDisponible(empresaId, datos.tipoId);
    await this.empleadoActivo(empresaId, empleadoId);
    const saldoBase = await this.saldoBase(empresaId, empleadoId, tipo.id);

    const m = await montosDeEmpleado(this.ctx.db, empresaId, empleadoId, tipo.id);
    const calculo = calcularAprobable(
      aCentimos(saldoBase.tope),
      m.pagado,
      m.comprometido,
      aCentimos(datos.montoSolicitado),
    );
    // UC-01.1: precondición "saldo disponible mayor que cero" (RN-05).
    if (calculo.disponible === 0) throw saldoCero();

    const { rows } = await this.ctx.db.query<FilaSolicitud>(
      `INSERT INTO solicitud_anticipo AS s (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNAS_SOLICITUD}`,
      [
        empresaId,
        empleadoId,
        tipo.id,
        datos.causal,
        datos.montoSolicitado,
        aMonto(calculo.aprobable),
      ],
    );
    return {
      ...aSolicitud(rows[0]),
      saldo: this.saldoVivo(saldoBase, m.pagado, m.comprometido, calculo.disponible),
      montoAjustado: calculo.ajustado,
    };
  }

  /** Edita causal o monto de un BORRADOR y recalcula la vista previa. */
  async editar(
    usuario: UsuarioAutenticado,
    id: string,
    cambios: Partial<Pick<DatosBorrador, 'causal' | 'montoSolicitado'>>,
  ): Promise<SolicitudConVistaPrevia> {
    const empresaId = this.empresaDe(usuario);
    const actual = await this.cargar(this.ctx.db, usuario, id);
    if (actual.estado !== 'BORRADOR') throw transicionInvalida(actual.estado, 'editar');
    const saldoBase = await this.saldoBase(empresaId, actual.empleado_id, actual.tipo_id);
    const monto = cambios.montoSolicitado ?? actual.monto_solicitado;

    const m = await montosDeEmpleado(this.ctx.db, empresaId, actual.empleado_id, actual.tipo_id);
    const calculo = calcularAprobable(
      aCentimos(saldoBase.tope),
      m.pagado,
      m.comprometido,
      aCentimos(monto),
    );
    const { rows } = await this.ctx.db.query<FilaSolicitud>(
      `UPDATE solicitud_anticipo AS s
          SET causal = $3, monto_solicitado = $4, monto_aprobable = $5
        WHERE s.id = $1 AND s.empresa_id = $2 AND s.estado = 'BORRADOR'
        RETURNING ${COLUMNAS_SOLICITUD}`,
      [id, empresaId, cambios.causal ?? actual.causal, monto, aMonto(calculo.aprobable)],
    );
    if (!rows[0]) throw transicionInvalida(actual.estado, 'editar');
    return {
      ...aSolicitud(rows[0]),
      saldo: this.saldoVivo(saldoBase, m.pagado, m.comprometido, calculo.disponible),
      montoAjustado: calculo.ajustado,
    };
  }

  // -------------------------------------------------------------------------
  // Soportes (RF-SOL-03, RNF-03)
  // -------------------------------------------------------------------------

  async adjuntarSoporte(
    usuario: UsuarioAutenticado,
    id: string,
    tipo: TipoSoporte,
    archivo: ArchivoSubido,
  ): Promise<Soporte> {
    if (!SOPORTES_ADJUNTABLES.includes(tipo)) {
      throw new ErrorHttp(
        400,
        'SOPORTE_GENERADO',
        'La planilla la genera ALFA al enviar; adjunta el presupuesto u otro soporte',
      );
    }
    const mime = detectarMime(archivo.contenido);
    if (!mime) {
      throw new ErrorHttp(400, 'TIPO_ARCHIVO', 'Solo se aceptan archivos PDF, JPG o PNG');
    }

    return enTransaccion(this.ctx.db, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      if (solicitud.estado !== 'BORRADOR') {
        throw transicionInvalida(solicitud.estado, 'adjuntar soportes a');
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { ruta, ...soporte } = await this.guardarSoporte(
        c,
        solicitud,
        tipo,
        nombreSeguro(archivo.nombre),
        mime,
        archivo.contenido,
      );
      return soporte;
    });
  }

  async eliminarSoporte(usuario: UsuarioAutenticado, id: string, soporteId: string): Promise<void> {
    const clave = await enTransaccion(this.ctx.db, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      if (solicitud.estado !== 'BORRADOR') {
        throw transicionInvalida(solicitud.estado, 'quitar soportes de');
      }
      const { rows } = await c.query<{ ruta_archivo: string }>(
        `DELETE FROM soporte_documental WHERE id = $1 AND solicitud_id = $2 RETURNING ruta_archivo`,
        [soporteId, id],
      );
      if (!rows[0]) throw noEncontrado('Soporte no encontrado');
      return rows[0].ruta_archivo;
    });
    await this.ctx.almacen.eliminar(clave).catch(registrarFallo('eliminar el soporte'));
  }

  /** Solo el dueño y RRHH de su empresa pueden descargar (RNF-03); cada descarga se audita. */
  async descargarSoporte(
    usuario: UsuarioAutenticado,
    id: string,
    soporteId: string,
  ): Promise<SoporteDescargado> {
    const solicitud = await this.cargar(this.ctx.db, usuario, id);
    const { rows } = await this.ctx.db.query<FilaSoporte>(
      `SELECT ${COLUMNAS_SOPORTE} FROM soporte_documental WHERE id = $1 AND solicitud_id = $2`,
      [soporteId, solicitud.id],
    );
    const soporte = rows[0];
    if (!soporte) throw noEncontrado('Soporte no encontrado');

    const contenido = this.ctx.cifrador.descifrar(
      await this.ctx.almacen.leer(soporte.ruta_archivo),
    );
    if (sha256(contenido) !== soporte.hash) {
      throw new Error(`El soporte ${soporte.id} no coincide con su hash`);
    }
    await this.ctx.deps.empresas.registrarAuditoria({
      empresaId: solicitud.empresa_id,
      usuarioId: usuario.id,
      accion: 'DESCARGA_SOPORTE',
      entidad: 'soporte_documental',
      entidadId: soporte.id,
      detalle: { solicitudId: solicitud.id, tipo: soporte.tipo },
    });
    return { nombre: soporte.nombre_archivo, mime: soporte.tipo_mime, contenido };
  }

  // -------------------------------------------------------------------------
  // Envío y procesamiento automático (UC-01.1 paso 4 y UC-01.2)
  // -------------------------------------------------------------------------

  /**
   * Envía la solicitud y la procesa en la misma operación: nunca queda en ENVIADA.
   * - Faltan soportes o el saldo es cero → 422 y sigue en BORRADOR (UC-01.1 3a, RN-05, RN-07).
   * - Causal no permitida → RECHAZADA por el sistema (UC-01.2 2a).
   * - Si no → EN_REVISION con el monto aprobable fijado (RN-04) y aviso a RRHH.
   */
  async enviar(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const empresaId = this.empresaDe(usuario);
    await this.exigirConsentimiento(usuario);
    const inicial = await this.cargar(this.ctx.db, usuario, id);
    if (inicial.estado !== 'BORRADOR') throw transicionInvalida(inicial.estado, 'enviar');

    const [tipo, empleado, empresa, saldoBase] = await Promise.all([
      this.tipoDisponible(empresaId, inicial.tipo_id),
      this.empleadoActivo(empresaId, inicial.empleado_id),
      this.ctx.deps.empresas.obtenerEmpresa(empresaId),
      this.saldoBase(empresaId, inicial.empleado_id, inicial.tipo_id),
    ]);
    const clavesGuardadas: string[] = [];

    try {
      const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
        const solicitud = await this.cargar(c, usuario, id, true);
        if (solicitud.estado !== 'BORRADOR') throw transicionInvalida(solicitud.estado, 'enviar');

        const adjuntos = await c.query<{ tipo: TipoSoporte }>(
          `SELECT DISTINCT tipo FROM soporte_documental WHERE solicitud_id = $1`,
          [id],
        );
        const presentes = new Set(adjuntos.rows.map((r) => r.tipo));
        const faltantes = tipo.soportesRequeridos.filter(
          (t) => !SOPORTES_GENERADOS.includes(t) && !presentes.has(t),
        );
        if (faltantes.length) {
          throw reglaDeNegocio('SOPORTES_INCOMPLETOS', `Falta adjuntar: ${faltantes.join(', ')}`, {
            faltantes,
          });
        }

        await bloquearSaldo(c, solicitud.empleado_id, solicitud.tipo_id);
        const m = await montosDeEmpleado(c, empresaId, solicitud.empleado_id, solicitud.tipo_id);
        const calculo = calcularAprobable(
          aCentimos(saldoBase.tope),
          m.pagado,
          m.comprometido,
          aCentimos(solicitud.monto_solicitado),
        );
        if (calculo.disponible === 0) throw saldoCero();

        const causalPermitida = tipo.causalesPermitidas.includes(solicitud.causal);
        const aprobable = aMonto(calculo.aprobable);

        // RN-07: ALFA genera la planilla y la guarda como un soporte más.
        const planilla = await generarPlanilla({
          solicitudId: solicitud.id,
          fecha: new Date(),
          empresa: { nombre: empresa?.nombre ?? '', rif: empresa?.rif ?? '' },
          empleado,
          tipo: { nombre: tipo.nombre, baseLegal: tipo.baseLegal },
          causal: solicitud.causal,
          montoSolicitado: solicitud.monto_solicitado,
          montoAprobable: aprobable,
          moneda: empresa?.moneda ?? 'VES',
        });
        const soportePlanilla = await this.guardarSoporte(
          c,
          solicitud,
          'PLANILLA',
          `planilla-${solicitud.id.slice(0, 8)}.pdf`,
          'application/pdf',
          planilla,
        );
        clavesGuardadas.push(soportePlanilla.ruta);

        const efectos: Efectos = {
          auditoria: [this.cambio(solicitud.estado, 'ENVIAR', 'ENVIADA')],
        };
        let fila: FilaSolicitud;
        if (causalPermitida) {
          fila = await this.actualizarEstado(c, solicitud, 'EN_REVISION', {
            monto_aprobable: aprobable,
          });
          efectos.auditoria.push(
            this.cambio('ENVIADA', 'VALIDACION_CORRECTA', 'EN_REVISION', {
              montoAprobable: aprobable,
              montoAjustado: calculo.ajustado,
            }),
          );
          efectos.evento = { tipo: 'solicitud_en_revision' };
        } else {
          const motivo = `La causal "${solicitud.causal}" no está permitida para ${tipo.nombre} (RN-06).`;
          fila = await this.actualizarEstado(c, solicitud, 'RECHAZADA', {
            motivo_rechazo: motivo,
            monto_aprobable: null,
          });
          efectos.auditoria.push(
            this.cambio('ENVIADA', 'VALIDACION_FALLIDA', 'RECHAZADA', { motivo }),
          );
          efectos.evento = { tipo: 'solicitud_rechazada', motivo };
        }
        efectos.recalcularSaldo = causalPermitida;
        return { fila, efectos };
      });

      await this.aplicarEfectos(fila, efectos);
      return this.detalle(this.ctx.db, fila);
    } catch (err) {
      // Si la transacción se revirtió, la planilla guardada queda huérfana: se borra.
      for (const clave of clavesGuardadas) {
        await this.ctx.almacen.eliminar(clave).catch(registrarFallo('limpiar la planilla'));
      }
      throw err;
    }
  }

  /** El empleado cancela en BORRADOR o EN_REVISION (RF-SOL-05). */
  async cancelar(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      const t = this.transicion(solicitud.estado, 'CANCELAR', 'cancelar');
      const fila = await this.actualizarEstado(c, solicitud, t.destino);
      const efectos: Efectos = {
        auditoria: [this.cambio(solicitud.estado, 'CANCELAR', t.destino)],
        evento: t.evento ? { tipo: t.evento } : undefined,
        recalcularSaldo: solicitud.estado === 'EN_REVISION',
      };
      return { fila, efectos };
    });
    await this.aplicarEfectos(fila, efectos);
    return this.detalle(this.ctx.db, fila);
  }

  // -------------------------------------------------------------------------
  // Decisión de RRHH (UC-01.3, RN-08, RN-09)
  // -------------------------------------------------------------------------

  async decidir(usuario: UsuarioAutenticado, id: string, d: Decision): Promise<DetalleSolicitud> {
    const empresaId = this.empresaDe(usuario);
    const inicial = await this.cargar(this.ctx.db, usuario, id);
    if (inicial.estado !== 'EN_REVISION') {
      throw transicionInvalida(inicial.estado, d.decision === 'APROBAR' ? 'aprobar' : 'rechazar');
    }
    const saldoBase =
      d.decision === 'APROBAR'
        ? await this.saldoBase(empresaId, inicial.empleado_id, inicial.tipo_id)
        : null;

    const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);

      if (d.decision === 'RECHAZAR') {
        const t = this.transicion(solicitud.estado, 'RECHAZAR', 'rechazar');
        const fila = await this.actualizarEstado(c, solicitud, t.destino, {
          motivo_rechazo: d.motivo,
        });
        return {
          fila,
          efectos: {
            auditoria: [this.cambio(solicitud.estado, 'RECHAZAR', t.destino, { motivo: d.motivo })],
            evento: { tipo: 'solicitud_rechazada' as const, motivo: d.motivo },
            recalcularSaldo: true,
          },
        };
      }

      const aprobar = this.transicion(solicitud.estado, 'APROBAR', 'aprobar');
      const emitir = this.transicion(
        aprobar.destino,
        'EMITIR_INSTRUCCION',
        'emitir la instrucción de',
      );
      const aprobable = solicitud.monto_aprobable;
      if (!aprobable || aCentimos(aprobable) === 0) {
        throw reglaDeNegocio('SIN_MONTO_APROBABLE', 'La solicitud no tiene monto aprobable');
      }

      // RNF-08: ninguna solicitud se aprueba por encima de lo disponible al momento de aprobar
      // (por ejemplo, si RRHH corrigió a la baja el salario del empleado después del envío).
      await bloquearSaldo(c, solicitud.empleado_id, solicitud.tipo_id);
      const m = await montosDeEmpleado(
        c,
        empresaId,
        solicitud.empleado_id,
        solicitud.tipo_id,
        solicitud.id,
      );
      const { disponible } = calcularAprobable(
        aCentimos(saldoBase!.tope),
        m.pagado,
        m.comprometido,
        aCentimos(aprobable),
      );
      if (aCentimos(aprobable) > disponible) {
        throw reglaDeNegocio(
          'SALDO_INSUFICIENTE',
          `El saldo disponible actual (${aMonto(disponible)}) es menor que el monto aprobable (${aprobable}). Rechaza la solicitud para que el empleado la vuelva a enviar.`,
        );
      }

      await this.actualizarEstado(c, solicitud, aprobar.destino);
      const { rows } = await c.query<FilaInstruccion>(
        `INSERT INTO instruccion_pago (solicitud_id, monto, canal) VALUES ($1, $2, $3)
         RETURNING ${COLUMNAS_INSTRUCCION}`,
        [solicitud.id, aprobable, d.canalPago],
      );
      const fila = await this.actualizarEstado(
        c,
        { ...solicitud, estado: aprobar.destino },
        emitir.destino,
      );
      return {
        fila,
        efectos: {
          auditoria: [
            this.cambio(solicitud.estado, 'APROBAR', aprobar.destino),
            this.cambio(aprobar.destino, 'EMITIR_INSTRUCCION', emitir.destino, {
              instruccionId: rows[0].id,
              monto: aprobable,
              canal: d.canalPago,
            }),
          ],
          evento: { tipo: 'solicitud_aprobada' as const },
        },
      };
    });

    await this.aplicarEfectos(fila, efectos);
    return this.detalle(this.ctx.db, fila);
  }

  // -------------------------------------------------------------------------
  // Confirmación de pago (UC-01.4, RN-09)
  // -------------------------------------------------------------------------

  async confirmarPago(
    usuario: UsuarioAutenticado,
    id: string,
    datos: ConfirmacionPago,
  ): Promise<DetalleSolicitud> {
    const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      if (solicitud.estado !== 'PAGO_INSTRUIDO') {
        throw transicionInvalida(solicitud.estado, 'confirmar el pago de');
      }
      const { rows } = await c.query<FilaInstruccion>(
        `SELECT ${COLUMNAS_INSTRUCCION} FROM instruccion_pago WHERE solicitud_id = $1 FOR UPDATE`,
        [solicitud.id],
      );
      const instruccion = rows[0];
      if (!instruccion)
        throw new Error(`La solicitud ${solicitud.id} no tiene instrucción de pago`);

      if (datos.resultado === 'INCIDENCIA') {
        // UC-01.4 flujo 2a: el pago no pudo ejecutarse y la solicitud sigue en PAGO_INSTRUIDO.
        await c.query(`UPDATE instruccion_pago SET incidencia = $2 WHERE id = $1`, [
          instruccion.id,
          datos.incidencia,
        ]);
        return {
          fila: solicitud,
          efectos: {
            auditoria: [
              {
                accion: 'INCIDENCIA_PAGO',
                detalle: { instruccionId: instruccion.id, incidencia: datos.incidencia },
              },
            ],
          } satisfies Efectos,
        };
      }

      const emision = hoyEnCaracas(instruccion.fecha_emision);
      if (datos.fechaPago < emision || datos.fechaPago > hoyEnCaracas()) {
        throw new ErrorHttp(
          400,
          'FECHA_PAGO',
          `La fecha de pago debe estar entre ${emision} y hoy`,
        );
      }
      const t = this.transicion(solicitud.estado, 'CONFIRMAR_PAGO', 'confirmar el pago de');
      await c.query(
        `UPDATE instruccion_pago SET referencia_pago = $2, fecha_confirmacion = $3 WHERE id = $1`,
        [instruccion.id, datos.referenciaPago, datos.fechaPago],
      );
      const fila = await this.actualizarEstado(c, solicitud, t.destino);
      return {
        fila,
        efectos: {
          auditoria: [
            this.cambio(solicitud.estado, 'CONFIRMAR_PAGO', t.destino, {
              referenciaPago: datos.referenciaPago,
              fechaPago: datos.fechaPago,
            }),
          ],
          evento: { tipo: 'pago_confirmado' as const },
          recalcularSaldo: true,
        } satisfies Efectos,
      };
    });
    await this.aplicarEfectos(fila, efectos);
    return this.detalle(this.ctx.db, fila);
  }

  // -------------------------------------------------------------------------
  // Auxiliares
  // -------------------------------------------------------------------------

  private empresaDe(usuario: UsuarioAutenticado): string {
    if (!usuario.empresaId) throw accesoDenegado('El usuario no pertenece a una empresa');
    return usuario.empresaId;
  }

  private empleadoDe(usuario: UsuarioAutenticado): string {
    if (!usuario.empleadoId) throw accesoDenegado('El usuario no está vinculado a un empleado');
    return usuario.empleadoId;
  }

  /**
   * Carga una solicitud de la empresa del usuario (RN-13). Si es de otra empresa o de otro
   * empleado (para el rol Empleado), responde 404: no se revela que existe.
   */
  private async cargar(
    db: Consultor,
    usuario: UsuarioAutenticado,
    id: string,
    paraActualizar = false,
  ): Promise<FilaSolicitud> {
    const { rows } = await db.query<FilaSolicitud>(
      `SELECT ${COLUMNAS_SOLICITUD} FROM solicitud_anticipo s
        WHERE s.id = $1 AND s.empresa_id = $2 ${paraActualizar ? 'FOR UPDATE' : ''}`,
      [id, this.empresaDe(usuario)],
    );
    const fila = rows[0];
    if (!fila || (usuario.rol === 'EMPLEADO' && fila.empleado_id !== usuario.empleadoId)) {
      throw noEncontrado('Solicitud no encontrada');
    }
    return fila;
  }

  private async detalle(db: Consultor, fila: FilaSolicitud): Promise<DetalleSolicitud> {
    const [soportes, instruccion, resumenes] = await Promise.all([
      db.query<FilaSoporte>(
        `SELECT ${COLUMNAS_SOPORTE} FROM soporte_documental WHERE solicitud_id = $1 ORDER BY fecha_carga, id`,
        [fila.id],
      ),
      db.query<FilaInstruccion>(
        `SELECT ${COLUMNAS_INSTRUCCION} FROM instruccion_pago WHERE solicitud_id = $1`,
        [fila.id],
      ),
      this.resumenesDeEmpleados(fila.empresa_id, [fila.empleado_id]),
    ]);
    return {
      ...aSolicitud(fila),
      soportes: soportes.rows.map(aSoporte),
      instruccionPago: instruccion.rows[0] ? aInstruccion(instruccion.rows[0]) : null,
      empleado: resumenes.get(fila.empleado_id) ?? null,
    };
  }

  private async exigirConsentimiento(usuario: UsuarioAutenticado): Promise<void> {
    if (!(await this.ctx.deps.empresas.tieneConsentimiento(usuario.id))) {
      throw new ErrorHttp(
        403,
        'CONSENTIMIENTO_REQUERIDO',
        'Debes aceptar la política de protección de datos antes de tu primera solicitud',
      );
    }
  }

  private async tipoDisponible(empresaId: string, tipoId: string): Promise<TipoDeAnticipo> {
    const tipo = await this.ctx.deps.empresas.obtenerTipoAnticipo(empresaId, tipoId);
    if (!tipo || !tipo.activo) {
      throw reglaDeNegocio('TIPO_NO_DISPONIBLE', 'El tipo de anticipo no está disponible');
    }
    if (!TIPOS_DEL_MVP.has(tipo.codigo)) {
      throw reglaDeNegocio('TIPO_NO_DISPONIBLE', `${tipo.nombre} todavía no está disponible`);
    }
    return tipo;
  }

  private async empleadoActivo(empresaId: string, empleadoId: string): Promise<Empleado> {
    const empleado = await this.ctx.deps.empleados.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) throw reglaDeNegocio('EMPLEADO_NO_ENCONTRADO', 'No se encontró el empleado');
    if (!empleado.activo) throw reglaDeNegocio('EMPLEADO_INACTIVO', 'El empleado está inactivo');
    return empleado;
  }

  /** Saldo precalculado por CU-03: de él se toma el tope (RN-02). */
  private async saldoBase(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible> {
    const saldo = await this.ctx.deps.empleados.obtenerSaldo(empresaId, empleadoId, tipoId);
    if (!saldo) {
      throw reglaDeNegocio(
        'SIN_SALDO',
        'El empleado no tiene saldo calculado para este tipo de anticipo',
      );
    }
    return saldo;
  }

  /** Saldo con lo pagado y lo comprometido calculados en vivo (RN-03). */
  private saldoVivo(
    base: SaldoDisponible,
    pagado: number,
    comprometido: number,
    disponible: number,
  ): SaldoDisponible {
    return {
      ...base,
      montoAnticipado: aMonto(pagado),
      montoComprometido: aMonto(comprometido),
      montoDisponible: aMonto(disponible),
      fechaCalculo: new Date().toISOString(),
    };
  }

  private async resumenesDeEmpleados(
    empresaId: string,
    ids: string[],
  ): Promise<Map<string, ResumenEmpleado>> {
    const unicos = [...new Set(ids)];
    const empleados = await Promise.all(
      unicos.map((id) => this.ctx.deps.empleados.obtenerEmpleado(empresaId, id).catch(() => null)),
    );
    const mapa = new Map<string, ResumenEmpleado>();
    for (const e of empleados) {
      if (e) mapa.set(e.id, { id: e.id, nombre: e.nombre, cedula: e.cedula, area: e.area });
    }
    return mapa;
  }

  private transicion(origen: EstadoSolicitud, accion: AccionSolicitud, verbo: string) {
    const t = buscarTransicion(origen, accion);
    if (!t) throw transicionInvalida(origen, verbo);
    return t;
  }

  private async actualizarEstado(
    c: PoolClient,
    solicitud: FilaSolicitud,
    destino: EstadoSolicitud,
    extra: { monto_aprobable?: string | null; motivo_rechazo?: string } = {},
  ): Promise<FilaSolicitud> {
    const { rows } = await c.query<FilaSolicitud>(
      `UPDATE solicitud_anticipo AS s
          SET estado = $3::estado_solicitud,
              monto_aprobable = CASE WHEN $4 THEN $5::numeric ELSE s.monto_aprobable END,
              motivo_rechazo = COALESCE($6, s.motivo_rechazo),
              fecha_envio = CASE WHEN $3::estado_solicitud IN ('ENVIADA', 'EN_REVISION') THEN COALESCE(s.fecha_envio, now()) ELSE s.fecha_envio END,
              fecha_decision = CASE WHEN $3::estado_solicitud IN ('PAGO_INSTRUIDO', 'RECHAZADA') THEN COALESCE(s.fecha_decision, now()) ELSE s.fecha_decision END,
              fecha_pago = CASE WHEN $3::estado_solicitud = 'PAGADA' THEN COALESCE(s.fecha_pago, now()) ELSE s.fecha_pago END
        WHERE s.id = $1 AND s.estado = $2
        RETURNING ${COLUMNAS_SOLICITUD}`,
      [
        solicitud.id,
        solicitud.estado,
        destino,
        'monto_aprobable' in extra,
        extra.monto_aprobable ?? null,
        extra.motivo_rechazo ?? null,
      ],
    );
    if (!rows[0]) throw transicionInvalida(solicitud.estado, 'actualizar');
    return rows[0];
  }

  private async guardarSoporte(
    c: PoolClient,
    solicitud: FilaSolicitud,
    tipo: TipoSoporte,
    nombre: string,
    mime: string,
    contenido: Buffer,
  ): Promise<Soporte & { ruta: string }> {
    const soporteId = randomUUID();
    const ruta = `${solicitud.empresa_id}/${solicitud.id}/${soporteId}`;
    await this.ctx.almacen.guardar(ruta, this.ctx.cifrador.cifrar(contenido));
    try {
      const { rows } = await c.query<FilaSoporte>(
        `INSERT INTO soporte_documental (id, solicitud_id, tipo, nombre_archivo, tipo_mime, tamano_bytes, ruta_archivo, hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNAS_SOPORTE}`,
        [soporteId, solicitud.id, tipo, nombre, mime, contenido.length, ruta, sha256(contenido)],
      );
      return { ...aSoporte(rows[0]), ruta };
    } catch (err) {
      await this.ctx.almacen.eliminar(ruta).catch(registrarFallo('limpiar el soporte'));
      throw err;
    }
  }

  private cambio(
    de: EstadoSolicitud,
    accion: AccionSolicitud,
    a: EstadoSolicitud,
    extra: Record<string, unknown> = {},
  ) {
    return { accion: 'CAMBIO_ESTADO', detalle: { de, accion, a, ...extra } };
  }

  /**
   * Transacción de un cambio de estado. La auditoría (RF-EMR-06) se escribe con el mismo
   * cliente antes del COMMIT: no hay cambio sin su registro ni registro sin su cambio.
   */
  private enTransaccionAuditada<T extends { fila: FilaSolicitud; efectos: Efectos }>(
    usuario: UsuarioAutenticado,
    fn: (c: PoolClient) => Promise<T>,
  ): Promise<T> {
    return enTransaccion(this.ctx.db, async (c) => {
      const resultado = await fn(c);
      for (const a of resultado.efectos.auditoria) {
        await this.ctx.deps.empresas.registrarAuditoria(
          {
            empresaId: resultado.fila.empresa_id,
            usuarioId: usuario.id,
            accion: a.accion,
            entidad: 'solicitud_anticipo',
            entidadId: resultado.fila.id,
            detalle: a.detalle,
          },
          c,
        );
      }
      return resultado;
    });
  }

  /**
   * Lo que ocurre después de confirmar la transacción: evento para CU-04 y recálculo del
   * saldo en CU-03. Un fallo en el aviso o en el recálculo no deshace la operación del
   * usuario (RNF-10). La auditoría ya se escribió dentro de la transacción.
   */
  private async aplicarEfectos(fila: FilaSolicitud, efectos: Efectos): Promise<void> {
    if (efectos.evento) {
      await this.ctx.deps.bus
        .publicar({
          evento: efectos.evento.tipo,
          empresaId: fila.empresa_id,
          solicitudId: fila.id,
          empleadoId: fila.empleado_id,
          motivo: efectos.evento.motivo,
          ocurridoEn: new Date().toISOString(),
        })
        .catch(registrarFallo(`publicar ${efectos.evento.tipo}`));
    }
    if (efectos.recalcularSaldo) {
      await this.ctx.deps.empleados
        .recalcularSaldo(fila.empresa_id, fila.empleado_id, fila.tipo_id)
        .catch(registrarFallo('recalcular el saldo'));
    }
  }
}

const saldoCero = () =>
  reglaDeNegocio('SALDO_CERO', 'No tienes saldo disponible para este tipo de anticipo (RN-05)');

const ZONA_CARACAS = 'America/Caracas';

/** Fecha de hoy (o de `ahora`) en Venezuela (YYYY-MM-DD). */
export function hoyEnCaracas(ahora = new Date()): string {
  return ahora.toLocaleDateString('en-CA', { timeZone: ZONA_CARACAS });
}

function registrarFallo(que: string) {
  return (err: unknown) => {
    if (process.env.NODE_ENV !== 'test') console.error(`[cu-01] no se pudo ${que}`, err);
  };
}
