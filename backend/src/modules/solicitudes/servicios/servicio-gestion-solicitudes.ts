/**
 * Capa de servicios de CU-01: aquí viven las reglas de negocio de la solicitud de anticipo (saldo y
 * tope, máquina de estados, soportes cifrados, aprobación y pago). Las rutas lo llaman con el
 * usuario autenticado; cada consulta filtra por empresa. Usa la capa de datos para el SQL y la de
 * dominio para los cálculos puros.
 *
 * Diagramas: componentes (33), solicitudes/servicios (src > modules > solicitudes); clases (21),
 *   cajas FiltrosSolicitudes, «utility» servicio-gestion-solicitudes, DatosBorrador, «type»
 *   Decision, «type» ConfirmacionPago, ArchivoSubido y 4 más.
 */

import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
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
import { enTransaccion, type Consultor } from '../../../shared/db/transaccion';
import { hoyEnCaracas, ZONA_CARACAS } from '../../../shared/fechas/zona-caracas';
import { accesoDenegado, ErrorHttp, noEncontrado } from '../../../shared/http/errores';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { detectarMime, nombreSeguro } from '../dominio/archivos';
import { sha256 } from '../dominio/cifrado';
import { bloquearSaldo, montosDeEmpleado } from '../datos/consultas';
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
} from '../datos/filas';
import { aCentimos, aMonto, calcularAprobable } from '../dominio/montos';
import { generarPlanilla } from '../dominio/planilla';
import { generarConstancia } from '../dominio/constancia';
import { aCsv, fechaCsv, montoCsv } from '../dominio/csv';
import type { ContextoSolicitudes } from '../contexto';

/**
 * Filtros del listado; `desde` y `hasta` son fechas AAAA-MM-DD en hora de Caracas.
 *
 * Diagramas: clases (21), caja FiltrosSolicitudes, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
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

/**
 * Datos mínimos para abrir una solicitud: tipo de anticipo, causal y monto pedido (texto, ej. "1500.00").
 *
 * Diagramas: clases (21), caja DatosBorrador, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
export interface DatosBorrador {
  tipoId: string;
  causal: string;
  montoSolicitado: string;
}

/**
 * Decisión de RRHH sobre una solicitud EN_REVISION; rechazar exige motivo (RN-08).
 *
 * Diagramas: clases (21), caja «type» Decision, fila «Alias de tipo», columna «Solicitudes
 *   (CU-01)».
 */
export type Decision =
  { decision: 'APROBAR'; canalPago: CanalPago } | { decision: 'RECHAZAR'; motivo: string };

/**
 * Resultado de Tesorería: PAGADO cierra la solicitud; INCIDENCIA la deja en PAGO_INSTRUIDO.
 *
 * Diagramas: clases (21), caja «type» ConfirmacionPago, fila «Alias de tipo», columna «Solicitudes
 *   (CU-01)».
 */
export type ConfirmacionPago =
  | { resultado: 'PAGADO'; referenciaPago: string; fechaPago: string }
  | { resultado: 'INCIDENCIA'; incidencia: string };

/**
 * Archivo recibido por HTTP: nombre original y bytes sin cifrar.
 *
 * Diagramas: clases (21), caja ArchivoSubido, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
export interface ArchivoSubido {
  nombre: string;
  contenido: Buffer;
}

/**
 * Soporte ya descifrado y listo para enviarse al navegador.
 *
 * Diagramas: clases (21), caja SoporteDescargado, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
export interface SoporteDescargado {
  nombre: string;
  mime: string;
  contenido: Buffer;
}

/**
 * Solicitud completa: datos, soportes e instrucción de pago (null hasta que RRHH aprueba).
 *
 * Diagramas: clases (21), caja «type» DetalleSolicitud, fila «Alias de tipo», columna «Solicitudes
 *   (CU-01)».
 */
export type DetalleSolicitud = SolicitudDeAnticipo & {
  soportes: Soporte[];
  instruccionPago: ReturnType<typeof aInstruccion> | null;
};

/** Tipos que el empleado adjunta; la planilla la genera ALFA (RN-07). */
const SOPORTES_ADJUNTABLES: readonly TipoSoporte[] = ['PRESUPUESTO', 'FACTURA', 'RECIBO'];

/** En el MVP solo existe el anticipo de prestaciones; los demás tipos llegan en entregas siguientes. */
const TIPOS_DEL_MVP = new Set(['PRESTACIONES']);

/**
 * Error 422: la petición es válida pero viola una regla de negocio.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:930 (enviar)
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1095 (decidir)
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1431 (tipoDisponible) y 3 más
 * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de apoyo»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules >
 *   solicitudes).
 */
const reglaDeNegocio = (codigo: string, mensaje: string, detalles?: unknown) =>
  new ErrorHttp(422, codigo, mensaje, detalles);

/**
 * Error 409: la acción no se permite desde el estado actual de la solicitud.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:753 (editar)
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:803 (adjuntarSoporte)
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:852 (eliminarSoporte) y 5 más
 * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de apoyo»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules >
 *   solicitudes).
 */
const transicionInvalida = (estado: EstadoSolicitud, accion: string) =>
  new ErrorHttp(
    409,
    'TRANSICION_INVALIDA',
    `No se puede ${accion} una solicitud en estado ${estado}`,
  );

/**
 * Lo que pasó en una operación: la auditoría va en la transacción; el resto, después del COMMIT.
 *
 * Diagramas: clases (21), caja Efectos, fila «Datos de entrada y salida (DTO)», columna
 *   «Solicitudes (CU-01)».
 */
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
 *
 * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
 *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
 */
export class ServicioGestionSolicitudes {
  /**
   * Recibe el contexto del módulo de solicitudes: base de datos, configuración, servicios de los
   * otros módulos, almacén de soportes y cifrador.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:145 (crearRutasSolicitudes)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  constructor(private readonly ctx: ContextoSolicitudes) {}

  // -------------------------------------------------------------------------
  // Consultas
  // -------------------------------------------------------------------------

  /** Lista paginada de la empresa; el empleado solo ve las suyas (RF-SOL-09) y los demás roles, con el resumen del empleado. */
  // [HU 2 SPRINT 2: CONSULTAR SOLICITUDES - PASO 4 SERVICIO Y SQL (LISTADO)]
  // Viene de `GET /api/solicitudes` en `rutas/rutas-solicitudes.ts`.
  // 1. Filtra siempre por `empresa_id` del token (RN-13) y convierte fechas a `America/Caracas`.
  // 2. Consulta `solicitud_anticipo` en PostgreSQL y pide nombres/cédulas a CU-03 (`deps.empleados.obtenerEmpleado`).
  // 3. REGRESA la página paginada a `ConsultarSolicitudes.tsx` (o `Solicitudes.tsx`).
  // Secuencia: [SOL-11.08] recorrido «Listar las solicitudes» (GET /api/solicitudes), paso 8 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-11.07 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
  //   Después: SOL-11.09 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
  // Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
  async listar(
    usuario: UsuarioAutenticado,
    filtros: FiltrosSolicitudes,
    p: Paginacion & { offset: number },
  ): Promise<Paginado<SolicitudDeAnticipo>> {
    const empresaId = this.empresaDe(usuario);
    // Se arma el WHERE con parámetros numerados ($1, $2...) para que ningún valor se concatene al SQL.
    const condiciones = ['s.empresa_id = $1'];
    const params: unknown[] = [empresaId];
    // Añade una condición cuyo `?` se reemplaza por el siguiente número de parámetro.
    // Secuencia: [SOL-11.11] recorrido «Listar las solicitudes» (GET /api/solicitudes), paso 11 de
    //   18.
    //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
    //   Antes:   SOL-11.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326 (empleadoDe)
    //   Después: SOL-11.12 backend/src/modules/solicitudes/datos/filas.ts:74 (aSolicitud)
    // Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de
    //   apoyo», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
    //   modules > solicitudes).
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

    // count(*) OVER () trae el total de filas sin paginar en cada fila, para armar la paginación en una consulta.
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
  /**
   * Condiciones SQL y parámetros de los filtros de la lista, sobre el alias `s`.
   *
   * Secuencia: [SOL-13.08] recorrido «Ver los totales con filtros» (GET /api/solicitudes/totales),
   *   paso 8 de 18.
   *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
   *   Antes:   SOL-13.07 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:371 (totales)
   *   Después: SOL-13.09 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   *   También es [SOL-14.08] «Exportar la consulta a Excel».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
   *   componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private condicionesDe(usuario: UsuarioAutenticado, filtros: FiltrosSolicitudes) {
    const empresaId = this.empresaDe(usuario);
    const condiciones = ['s.empresa_id = $1'];
    const params: unknown[] = [empresaId];
    /**
     * Secuencia: [SOL-13.11] recorrido «Ver los totales con filtros» (GET
     *   /api/solicitudes/totales), paso 11 de 18.
     *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
     *   Antes:   SOL-13.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326 (empleadoDe)
     *   Después: SOL-13.12 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:393 (horas)
     *   También es [SOL-14.11] «Exportar la consulta a Excel».
     * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de
     *   apoyo», columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src >
     *   modules > solicitudes).
     */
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

  // [HU 2 SPRINT 2: CONSULTAR SOLICITUDES - PASO 4 SERVICIO Y SQL (TOTALES + TIEMPOS)]
  // Viene de `GET /api/solicitudes/totales` en `rutas/rutas-solicitudes.ts`.
  // 1. Ejecuta 3 consultas SQL en paralelo sobre `solicitud_anticipo`: totales por estado, totales por tipo y `tiempos` (horas promedio y <= 48h).
  // 2. Traduce cada `tipo_id` a su código pidiendo `obtenerTipoAnticipo` a CU-02 (`deps.empresas`).
  // 3. REGRESA `{ porEstado, porTipo, tiempos }` -> se pinta en `ConsultarSolicitudes.tsx`.
  // Secuencia: [SOL-13.07] recorrido «Ver los totales con filtros» (GET /api/solicitudes/totales),
  //   paso 7 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-13.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  //   Después: SOL-13.08 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:329 (condicionesDe)
  // Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/servicios (src > modules > solicitudes).
  async totales(
    usuario: UsuarioAutenticado,
    filtros: FiltrosSolicitudes,
  ): Promise<TotalesSolicitudes> {
    const { empresaId, donde, params } = this.condicionesDe(usuario, filtros);

    // El monto se suma en PostgreSQL (NUMERIC) y se lee como texto: exacto al céntimo (RNF-08).
    const monto =
      'coalesce(sum(coalesce(s.monto_aprobable, s.monto_solicitado)), 0)::numeric(14,2)::text';
    /**
     * Arma la expresión SQL que promedia las horas entre dos fechas de la solicitud, contando solo
     * las que tienen ambas fechas.
     *
     * Secuencia: [SOL-13.12] recorrido «Ver los totales con filtros» (GET
     *   /api/solicitudes/totales), paso 12 de 18.
     *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
     *   Antes:   SOL-13.11 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:344 (agregar)
     *   Después: SOL-13.13 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111 (obtenerTipoAnticipo)
     * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de
     *   apoyo», columna «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior
     *   y no lo lista); componentes (33), solicitudes/servicios (src > modules > solicitudes).
     */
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
    /**
     * Convierte a número el promedio de horas que llega como texto y lo redondea a un decimal; si
     * no hay dato, devuelve null.
     *
     * Secuencia: [SOL-13.18] recorrido «Ver los totales con filtros» (GET
     *   /api/solicitudes/totales), paso 18 de 18.
     *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
     *   Antes:   SOL-13.17 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:466 (orden)
     *   Después: la respuesta vuelve a SOL-13.01 frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
     * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de
     *   apoyo», columna «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior
     *   y no lo lista); componentes (33), solicitudes/servicios (src > modules > solicitudes).
     */
    const horasRedondeadas = (v: string | null) =>
      v === null ? null : Math.round(Number(v) * 10) / 10;

    // El código de cada tipo es dato de CU-02: se pide por su contrato.
    const porTipo: TotalesSolicitudes['porTipo'] = [];
    for (const fila of tipos.rows) {
      const tipo = await this.ctx.deps.empresas.obtenerTipoAnticipo(empresaId, fila.tipo_id);
      if (tipo) porTipo.push({ codigo: tipo.codigo, cantidad: fila.cantidad, monto: fila.monto });
    }
    /**
     * Dada una lista de referencia, devuelve una función que da la posición de un elemento en ella;
     * sirve para ordenar los totales según el catálogo.
     *
     * Secuencia: [SOL-13.17] recorrido «Ver los totales con filtros» (GET
     *   /api/solicitudes/totales), paso 17 de 18.
     *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
     *   Antes:   SOL-13.16 backend/src/modules/empresas/datos/filas.ts:136 (aTipo)
     *   Después: SOL-13.18 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:444 (horasRedondeadas)
     * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de
     *   apoyo», columna «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior
     *   y no lo lista); componentes (33), solicitudes/servicios (src > modules > solicitudes).
     */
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
  // [HU 2 SPRINT 2: CONSULTAR SOLICITUDES - PASO 4 SERVICIO Y SQL (EXPORTAR EXCEL)]
  // Viene de `GET /api/solicitudes/exportar` en `rutas/rutas-solicitudes.ts`.
  // 1. Consulta `solicitud_anticipo LEFT JOIN instruccion_pago` en PostgreSQL.
  // 2. Cruza tipos (CU-02) y empleados (CU-03), genera el CSV con `aCsv` (`dominio/csv.ts`) y audita `EXPORTACION_SOLICITUDES` en CU-02.
  // 3. REGRESA el archivo CSV -> `ConsultarSolicitudes.tsx` lo descarga con `guardarArchivo`.
  // Secuencia: [SOL-14.07] recorrido «Exportar la consulta a Excel» (GET
  //   /api/solicitudes/exportar), paso 7 de 26.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-14.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  //   Después: SOL-14.08 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:329 (condicionesDe)
  // Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/servicios (src > modules > solicitudes).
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
  // [HU 1 SPRINT 2: PAGAR SOLICITUD - PASO 4 SERVICIO (CONSTANCIA PDF)]
  // Viene de `GET /api/solicitudes/:id/constancia` en `rutas/rutas-solicitudes.ts`.
  // 1. Verifica que la solicitud esté `PAGADA`, lee `instruccion_pago`, empresa (CU-02) y empleado (CU-03).
  // 2. Genera el PDF con `generarConstancia` (`dominio/constancia.ts`), audita `DESCARGA_CONSTANCIA` y REGRESA el PDF a `DetalleSolicitud.tsx`.
  // Secuencia: [SOL-10.09] recorrido «Descargar la constancia del pago» (GET
  //   /api/solicitudes/:id/constancia), paso 9 de 31.
  //   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-10.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: SOL-10.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346 (cargar)
  // Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/servicios (src > modules > solicitudes).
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

  /**
   * Detalle de una solicitud; 404 si es de otra empresa o, para el empleado, de otro empleado.
   *
   * Secuencia: [SOL-12.09] recorrido «Ver el detalle de la solicitud» (GET /api/solicitudes/:id),
   *   paso 9 de 18.
   *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
   *   Antes:   SOL-12.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-12.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346 (cargar)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async obtener(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const fila = await this.cargar(this.ctx.db, usuario, id);
    return this.detalle(this.ctx.db, fila);
  }

  // -------------------------------------------------------------------------
  // Borrador (UC-01.1 pasos 1 y 2)
  // -------------------------------------------------------------------------

  /**
   * Crea la solicitud en BORRADOR y devuelve el saldo y el monto aprobable (RF-SOL-01, RF-SOL-02).
   *
   * Secuencia: [SOL-01.07] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 7 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 34,
   *     mensaje 3; 04, mensaje 18.
   *   Antes:   SOL-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   *   Después: SOL-01.08 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async crear(usuario: UsuarioAutenticado, datos: DatosBorrador): Promise<SolicitudConVistaPrevia> {
    const empresaId = this.empresaDe(usuario);
    const empleadoId = this.empleadoDe(usuario);
    await this.exigirConsentimiento(usuario);
    const tipo = await this.tipoDisponible(empresaId, datos.tipoId);
    await this.empleadoActivo(empresaId, empleadoId);
    // El tope viene del saldo precalculado de CU-03 (75 % de la garantía); lo pagado y lo comprometido
    // se calculan en vivo desde las solicitudes (RN-03).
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

    // Se guarda el monto aprobable desde el borrador: es la vista previa; se recalcula al enviar.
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

  /**
   * Edita causal o monto de un BORRADOR y recalcula la vista previa.
   *
   * Secuencia: [SOL-02.09] recorrido «Cambiar el monto del borrador» (PATCH /api/solicitudes/:id),
   *   paso 9 de 25.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-02.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-02.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async editar(
    usuario: UsuarioAutenticado,
    id: string,
    cambios: Partial<Pick<DatosBorrador, 'causal' | 'montoSolicitado'>>,
  ): Promise<SolicitudConVistaPrevia> {
    const empresaId = this.empresaDe(usuario);
    const actual = await this.cargar(this.ctx.db, usuario, id);
    if (actual.estado !== 'BORRADOR') throw transicionInvalida(actual.estado, 'editar');
    // El estado se verificó arriba; el UPDATE de más abajo vuelve a exigir BORRADOR por si otra petición cambió la solicitud.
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

  /**
   * Adjunta un soporte (PDF, JPG o PNG) a un BORRADOR: valida tipo y contenido real, lo cifra y lo guarda.
   *
   * Secuencia: [SOL-03.11] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 11 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 34,
   *     mensaje 10; 05, mensaje 5.
   *   Antes:   SOL-03.10 backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:106 (recibirArchivo)
   *   Después: SOL-03.12 backend/src/modules/solicitudes/dominio/archivos.ts:38 (detectarMime)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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
    // El tipo se deduce del contenido, no de la extensión ni del encabezado que manda el navegador.
    const mime = detectarMime(archivo.contenido);
    if (!mime) {
      throw new ErrorHttp(400, 'TIPO_ARCHIVO', 'Solo se aceptan archivos PDF, JPG o PNG');
    }

    return enTransaccion(this.ctx.db, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      if (solicitud.estado !== 'BORRADOR') {
        throw transicionInvalida(solicitud.estado, 'adjuntar soportes a');
      }
      // `ruta` es interna del almacén y no se devuelve al cliente.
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

  /**
   * Quita un soporte de un BORRADOR: primero la fila (en transacción) y después el archivo del almacén.
   *
   * Secuencia: [SOL-04.09] recorrido «Quitar un soporte» (DELETE
   *   /api/solicitudes/:id/soportes/:soporteId), paso 9 de 15.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-04.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-04.10 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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
    // Si falla el borrado del archivo solo se registra: la solicitud ya quedó consistente.
    await this.ctx.almacen.eliminar(clave).catch(registrarFallo('eliminar el soporte'));
  }

  /**
   * Solo el dueño y RRHH de su empresa pueden descargar (RNF-03); cada descarga se audita.
   *
   * Secuencia: [SOL-08.08] recorrido «Descargar un soporte» (GET
   *   /api/solicitudes/:id/soportes/:soporteId), paso 8 de 17.
   *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-08.07 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-08.09 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346 (cargar)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

    // Se lee del almacén, se descifra y se compara la huella guardada para detectar archivos alterados.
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
   *
   * Secuencia: [SOL-05.09] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   9 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 34,
   *     mensaje 18; 05, mensaje 24.
   *   Antes:   SOL-05.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-05.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async enviar(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const empresaId = this.empresaDe(usuario);
    await this.exigirConsentimiento(usuario);
    const inicial = await this.cargar(this.ctx.db, usuario, id);
    if (inicial.estado !== 'BORRADOR') throw transicionInvalida(inicial.estado, 'enviar');

    // Consultas independientes entre sí: se lanzan en paralelo.
    const [tipo, empleado, empresa, saldoBase] = await Promise.all([
      this.tipoDisponible(empresaId, inicial.tipo_id),
      this.empleadoActivo(empresaId, inicial.empleado_id),
      this.ctx.deps.empresas.obtenerEmpresa(empresaId),
      this.saldoBase(empresaId, inicial.empleado_id, inicial.tipo_id),
    ]);
    // Archivos escritos durante la operación; si la transacción falla se borran (ver el catch).
    const clavesGuardadas: string[] = [];

    try {
      const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
        const solicitud = await this.cargar(c, usuario, id, true);
        if (solicitud.estado !== 'BORRADOR') throw transicionInvalida(solicitud.estado, 'enviar');

        // Tipos de soporte ya adjuntos; abajo se exigen los que pide el tipo de anticipo (la planilla no, la genera ALFA).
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

        // Se serializa el saldo del empleado y se recalcula el aprobable con lo pagado y comprometido de
        // este instante (RN-03, RN-04): dos envíos simultáneos no pueden comprometer el mismo dinero.
        await bloquearSaldo(c, solicitud.empleado_id, solicitud.tipo_id);
        const m = await montosDeEmpleado(c, empresaId, solicitud.empleado_id, solicitud.tipo_id);
        const calculo = calcularAprobable(
          aCentimos(saldoBase.tope),
          m.pagado,
          m.comprometido,
          aCentimos(solicitud.monto_solicitado),
        );
        if (calculo.disponible === 0) throw saldoCero();

        // Si la causal no está permitida (RN-06) el sistema rechaza la solicitud en lugar de enviarla a RRHH.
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

        // Se auditan las dos transiciones (BORRADOR -> ENVIADA y ENVIADA -> destino) aunque ocurran juntas.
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
        // Al enviar, solo si queda EN_REVISION pasa a comprometer saldo (RECHAZADA no compromete), por
        // eso solo entonces se pide recalcular. También comprometen APROBADA y PAGO_INSTRUIDO.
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

  /**
   * El empleado cancela en BORRADOR o EN_REVISION (RF-SOL-05).
   *
   * Secuencia: [SOL-06.09] recorrido «Descartar o cancelar la solicitud» (POST
   *   /api/solicitudes/:id/cancelar), paso 9 de 40.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 74.
   *   Antes:   SOL-06.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-06.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676 (enTransaccionAuditada)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async cancelar(usuario: UsuarioAutenticado, id: string): Promise<DetalleSolicitud> {
    const { fila, efectos } = await this.enTransaccionAuditada(usuario, async (c) => {
      const solicitud = await this.cargar(c, usuario, id, true);
      // La máquina de estados decide si se puede cancelar y a qué estado pasa (CANCELADA).
      const t = this.transicion(solicitud.estado, 'CANCELAR', 'cancelar');
      const fila = await this.actualizarEstado(c, solicitud, t.destino);
      const efectos: Efectos = {
        auditoria: [this.cambio(solicitud.estado, 'CANCELAR', t.destino)],
        evento: t.evento ? { tipo: t.evento } : undefined,
        // Solo si estaba EN_REVISION había saldo comprometido que liberar.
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

  /**
   * RRHH aprueba o rechaza una solicitud EN_REVISION.
   * - Rechazar: pasa a RECHAZADA con motivo y libera el saldo comprometido.
   * - Aprobar: pasa a APROBADA y, en la misma transacción, a PAGO_INSTRUIDO con su instrucción de pago.
   *
   * Secuencia: [SOL-07.09] recorrido «Aprobar o rechazar la solicitud» (PATCH
   *   /api/solicitudes/:id/decision), paso 9 de 48.
   *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-07.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: SOL-07.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  async decidir(usuario: UsuarioAutenticado, id: string, d: Decision): Promise<DetalleSolicitud> {
    const empresaId = this.empresaDe(usuario);
    const inicial = await this.cargar(this.ctx.db, usuario, id);
    if (inicial.estado !== 'EN_REVISION') {
      throw transicionInvalida(inicial.estado, d.decision === 'APROBAR' ? 'aprobar' : 'rechazar');
    }
    // Solo aprobar necesita el tope del saldo; rechazar no valida dinero.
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

      // Aprobar encadena dos transiciones: APROBAR (-> APROBADA) y EMITIR_INSTRUCCION (-> PAGO_INSTRUIDO).
      const aprobar = this.transicion(solicitud.estado, 'APROBAR', 'aprobar');
      const emitir = this.transicion(
        aprobar.destino,
        'EMITIR_INSTRUCCION',
        'emitir la instrucción de',
      );
      const aprobable = solicitud.monto_aprobable;
      // Sin monto aprobable positivo no hay nada que pagar.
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
      // Se excluye esta solicitud de lo comprometido para no contarla dos veces.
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

      // Orden: pasa a APROBADA, se crea la instrucción de pago y luego se pasa a PAGO_INSTRUIDO.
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

  /**
   * Tesorería confirma el pago de una solicitud en PAGO_INSTRUIDO.
   * PAGADO la pasa a PAGADA (el monto se vuelve "pagado" y sale de "comprometido");
   * INCIDENCIA solo anota el problema y deja la solicitud en PAGO_INSTRUIDO.
   */
  // [HU 1 SPRINT 2: PAGAR SOLICITUD - PASO 4 SERVICIO, TRANSACCIÓN SQL Y EVENTOS]
  // Viene de `POST /api/solicitudes/:id/confirmacion-pago` en `rutas/rutas-solicitudes.ts`.
  // Flujo básico (`resultado === 'PAGADO'`):
  // 1. Abre transacción (`enTransaccionAuditada`) y bloquea solicitud e `instruccion_pago` con `FOR UPDATE`.
  // 2. Valida `fechaPago` en hora de Caracas (`shared/fechas/zona-caracas.ts`).
  // 3. Actualiza `instruccion_pago` (`referencia_pago`, `fecha_confirmacion`) y pasa `solicitud_anticipo` a `PAGADA` (`actualizarEstado`).
  // 4. Audita `CAMBIO_ESTADO` (`CONFIRMAR_PAGO`) dentro de la transacción (vía CU-02).
  // 5. En `aplicarEfectos` (post-commit):
  //    - Publica evento `pago_confirmado` en el bus -> SALTA A CU-04 (`modules/notificaciones/servicios/servicio-notificaciones-pg.ts`) para avisar a Empleado y Finanzas.
  //    - Llama `deps.empleados.recalcularSaldo` -> SALTA A CU-03 (`modules/empleados/servicios/servicio-empleados-pg.ts`) para actualizar el saldo del empleado.
  // 6. REGRESA el detalle actualizado -> `DetalleSolicitud.tsx` muestra estado "Pagada" y el botón "Descargar constancia (PDF)".
  // Secuencia: [SOL-09.09] recorrido «Confirmar el pago» (POST
  //   /api/solicitudes/:id/confirmacion-pago), paso 9 de 41.
  //   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-09.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: SOL-09.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676 (enTransaccionAuditada)
  // Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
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

      // La fecha de pago no puede ser anterior a la emisión de la instrucción ni futura (día de Caracas).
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

  /**
   * Empresa del usuario; lanza 403 para quien no pertenece a una (por ejemplo, el administrador de la plataforma).
   *
   * Secuencia: paso común de 14 recorridos. Por ejemplo, [SOL-01.08] «Guardar el borrador» (POST
   *   /api/solicitudes), paso 8 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.07 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:702 (crear)
   *   Después: SOL-01.09 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326 (empleadoDe)
   *   Es el paso [SOL-01.08] [SOL-02.10] [SOL-03.15] [SOL-04.12] [SOL-05.10] [SOL-06.15]
   *     [SOL-07.10] [SOL-08.10] [SOL-09.15] [SOL-10.11] [SOL-11.09] [SOL-12.11] [SOL-13.09]
   *     [SOL-14.09]. Para seguir otro recorrido, busca su código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private empresaDe(usuario: UsuarioAutenticado): string {
    if (!usuario.empresaId) throw accesoDenegado('El usuario no pertenece a una empresa');
    return usuario.empresaId;
  }

  /**
   * Empleado vinculado al usuario; lanza 403 si no lo tiene.
   *
   * Secuencia: [SOL-01.09] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 9 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.08 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   *   Después: SOL-01.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1410 (exigirConsentimiento)
   *   También es [SOL-11.10] «Listar las solicitudes»; [SOL-13.10] «Ver los totales con filtros»;
   *     [SOL-14.10] «Exportar la consulta a Excel».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private empleadoDe(usuario: UsuarioAutenticado): string {
    if (!usuario.empleadoId) throw accesoDenegado('El usuario no está vinculado a un empleado');
    return usuario.empleadoId;
  }

  /**
   * Carga una solicitud de la empresa del usuario (RN-13). Si es de otra empresa o de otro
   * empleado (para el rol Empleado), responde 404: no se revela que existe.
   *
   * Secuencia: paso común de 10 recorridos. Por ejemplo, [SOL-02.11] «Cambiar el monto del
   *   borrador» (PATCH /api/solicitudes/:id), paso 11 de 25.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-02.10 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   *   Después: SOL-02.12 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472 (saldoBase)
   *   Es el paso [SOL-02.11] [SOL-03.14] [SOL-04.11] [SOL-05.14] [SOL-06.14] [SOL-07.11]
   *     [SOL-08.09] [SOL-09.14] [SOL-10.10] [SOL-12.10]. Para seguir otro recorrido, busca su
   *     código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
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

  /**
   * Arma el detalle de una fila: soportes, instrucción de pago y resumen del empleado, en paralelo.
   *
   * Secuencia: [SOL-05.65] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   65 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
   *     mensaje 52.
   *   Antes:   SOL-05.64 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135 (recalcularSaldo)
   *   Después: SOL-05.66 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526 (resumenesDeEmpleados)
   *   También es [SOL-06.35] «Descartar o cancelar la solicitud»; [SOL-07.43] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.36] «Confirmar el pago»; [SOL-12.12] «Ver el detalle de la
   *     solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * El empleado debe haber aceptado la política de protección de datos antes de crear o enviar solicitudes.
   *
   * Secuencia: [SOL-01.10] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 10 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.09 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326 (empleadoDe)
   *   Después: SOL-01.11 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:219 (tieneConsentimiento)
   *   También es [SOL-05.11] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private async exigirConsentimiento(usuario: UsuarioAutenticado): Promise<void> {
    if (!(await this.ctx.deps.empresas.tieneConsentimiento(usuario.id))) {
      throw new ErrorHttp(
        403,
        'CONSENTIMIENTO_REQUERIDO',
        'Debes aceptar la política de protección de datos antes de tu primera solicitud',
      );
    }
  }

  /**
   * Obtiene el tipo de anticipo de la empresa; lo rechaza si está inactivo o aún no existe en el MVP.
   *
   * Secuencia: [SOL-01.13] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 13 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.12 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46 (sonUuids)
   *   Después: SOL-01.14 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111 (obtenerTipoAnticipo)
   *   También es [SOL-05.15] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Obtiene al empleado de la empresa; falla si no existe o está inactivo.
   *
   * Secuencia: [SOL-01.16] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 16 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.15 backend/src/modules/empresas/datos/filas.ts:136 (aTipo)
   *   Después: SOL-01.17 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75 (obtenerEmpleado)
   *   También es [SOL-05.18] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private async empleadoActivo(empresaId: string, empleadoId: string): Promise<Empleado> {
    const empleado = await this.ctx.deps.empleados.obtenerEmpleado(empresaId, empleadoId);
    if (!empleado) throw reglaDeNegocio('EMPLEADO_NO_ENCONTRADO', 'No se encontró el empleado');
    if (!empleado.activo) throw reglaDeNegocio('EMPLEADO_INACTIVO', 'El empleado está inactivo');
    return empleado;
  }

  /**
   * Saldo precalculado por CU-03: de él se toma el tope (RN-02).
   *
   * Secuencia: [SOL-01.20] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 20 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.19 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
   *   Después: SOL-01.21 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:101 (obtenerSaldo)
   *   También es [SOL-02.12] «Cambiar el monto del borrador»; [SOL-05.23] «Enviar la solicitud»;
   *     [SOL-07.12] «Aprobar o rechazar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Saldo con lo pagado y lo comprometido calculados en vivo (RN-03).
   *
   * Secuencia: [SOL-01.31] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 31 de 31.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-01.30 backend/src/modules/solicitudes/datos/filas.ts:59 (iso)
   *   Después: la respuesta vuelve a SOL-01.01 frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:92 (guardar)
   *   También es [SOL-02.25] «Cambiar el monto del borrador».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Datos básicos de varios empleados en un mapa por id; un empleado no encontrado simplemente no aparece.
   *
   * Secuencia: paso común de 7 recorridos. Por ejemplo, [SOL-05.66] «Enviar la solicitud» (POST
   *   /api/solicitudes/:id/enviar), paso 66 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.65 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379 (detalle)
   *   Después: SOL-05.67 backend/src/modules/solicitudes/datos/filas.ts:74 (aSolicitud)
   *   Es el paso [SOL-05.66] [SOL-06.36] [SOL-07.44] [SOL-09.37] [SOL-11.14] [SOL-12.13]
   *     [SOL-14.16]. Para seguir otro recorrido, busca su código con el número siguiente.
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Pide a la máquina de estados (shared) la transición de origen + acción; lanza 409 si no existe.
   *
   * Secuencia: [SOL-06.16] recorrido «Descartar o cancelar la solicitud» (POST
   *   /api/solicitudes/:id/cancelar), paso 16 de 40.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-06.15 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
   *   Después: SOL-06.17 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574 (actualizarEstado)
   *   También es [SOL-07.23] «Aprobar o rechazar la solicitud»; [SOL-09.17] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
  private transicion(origen: EstadoSolicitud, accion: AccionSolicitud, verbo: string) {
    const t = buscarTransicion(origen, accion);
    if (!t) throw transicionInvalida(origen, verbo);
    return t;
  }

  /**
   * Cambia el estado de la solicitud. El WHERE exige que siga en el estado de origen, así dos
   * peticiones simultáneas no pueden aplicar la misma transición dos veces (control optimista).
   * `extra` fija opcionalmente el monto aprobable (puede ponerlo en null) o el motivo de rechazo.
   *
   * Secuencia: [SOL-05.54] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   54 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.53 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1653 (cambio)
   *   Después: SOL-05.55 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714 (aplicarEfectos)
   *   También es [SOL-06.17] «Descartar o cancelar la solicitud»; [SOL-07.24] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.18] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Cifra el archivo, lo guarda en el almacén y registra su fila con la huella del contenido original.
   * La clave es empresa/solicitud/soporte. Si el INSERT falla, borra el archivo recién guardado.
   *
   * Secuencia: [SOL-03.17] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
   *   paso 17 de 24.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-03.16 backend/src/modules/solicitudes/dominio/archivos.ts:54 (nombreSeguro)
   *   Después: SOL-03.18 backend/src/modules/solicitudes/dominio/cifrado.ts:76 (cifrar)
   *   También es [SOL-05.45] «Enviar la solicitud».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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

  /**
   * Entrada de auditoría de un cambio de estado: de qué estado, con qué acción y a cuál.
   *
   * Secuencia: [SOL-05.53] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   53 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.52 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763 (registrarFallo)
   *   Después: SOL-05.54 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574 (actualizarEstado)
   *   También es [SOL-06.18] «Descartar o cancelar la solicitud»; [SOL-07.25] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.19] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
   */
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
   *
   * Secuencia: [SOL-05.28] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   28 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.27 backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188 (recalcular)
   *   Después: SOL-05.29 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
   *   También es [SOL-06.10] «Descartar o cancelar la solicitud»; [SOL-07.19] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.10] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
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
   *
   * Secuencia: [SOL-05.55] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
   *   55 de 69.
   *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
   *   Antes:   SOL-05.54 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574 (actualizarEstado)
   *   Después: SOL-05.56 backend/src/shared/eventos/bus.ts:68 (publicar)
   *   También es [SOL-06.19] «Descartar o cancelar la solicitud»; [SOL-07.31] «Aprobar o rechazar
   *     la solicitud»; [SOL-09.20] «Confirmar el pago».
   * Diagramas: clases (21), caja «control» ServicioGestionSolicitudes, fila «Servicios», columna
   *   «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules > solicitudes).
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

/**
 * Error 422 cuando el empleado no tiene saldo disponible (RN-05).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:702 (crear)
 *   Antes:   backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:930 (enviar)
 * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de apoyo»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules >
 *   solicitudes).
 */
const saldoCero = () =>
  reglaDeNegocio('SALDO_CERO', 'No tienes saldo disponible para este tipo de anticipo (RN-05)');

/**
 * Manejador para tareas secundarias: registra el fallo en consola (salvo en pruebas) sin interrumpir.
 *
 * Secuencia: [SOL-03.24] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   24 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.23 backend/src/modules/solicitudes/datos/almacen.ts:206 (eliminar)
 *   Después: la respuesta vuelve a SOL-03.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:490 (subir)
 *   También es [SOL-04.15] «Quitar un soporte»; [SOL-05.52] «Enviar la solicitud»; [SOL-06.30]
 *     «Descartar o cancelar la solicitud»; [SOL-07.41] «Aprobar o rechazar la solicitud»;
 *     [SOL-09.31] «Confirmar el pago».
 * Diagramas: clases (21), caja «utility» servicio-gestion-solicitudes, fila «Funciones de apoyo»,
 *   columna «Solicitudes (CU-01)»; componentes (33), solicitudes/servicios (src > modules >
 *   solicitudes).
 */
function registrarFallo(que: string) {
  return (err: unknown) => {
    if (process.env.NODE_ENV !== 'test') console.error(`[cu-01] no se pudo ${que}`, err);
  };
}
