/**
 * Capa de servicios de CU-03: reglas de negocio de la gestión de empleados (listar, consultar,
 * registrar, modificar y desactivar), con aislamiento por empresa y control de quién puede ver a
 * quién. Las rutas lo llaman con el usuario autenticado. Usa la capa de datos para el SQL y la de
 * dominio para el cálculo del saldo.
 *
 * Diagramas: componentes (33), empleados/servicios (src > modules > empleados); clases (21), cajas
 *   EmpleadoNuevo, «type» EmpleadoCambios, «type» CampoEditable, «utility»
 *   servicio-gestion-empleados, FiltrosEmpleados, EmpleadoAutorizado y 1 más.
 */

import type { Empleado, Paginado, TipoDeAnticipo } from '@alfa/shared';
import { enTransaccion } from '../../../shared/db/transaccion';
import { accesoDenegado, ErrorHttp, noEncontrado } from '../../../shared/http/errores';
import { esUuid } from '../../../shared/http/ids';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import {
  empresaDelUsuario,
  type UsuarioAutenticado,
} from '../../../shared/middleware/autenticacion';
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';
import { aCentimos, tieneSaldo } from '../dominio/calculo';
import type { ContextoEmpleados } from '../contexto';
import { escaparComodines } from '../dominio/esquemas';
import { aEmpleado, COLUMNAS_EMPLEADO, type FilaEmpleado } from '../datos/filas';
import { guardarSaldo } from '../datos/saldos';

/**
 * Datos para registrar a un empleado (ya validados por `esquemas.ts`).
 *
 * Diagramas: clases (21), caja EmpleadoNuevo, fila «Datos de entrada y salida (DTO)», columna
 *   «Empleados (CU-03)».
 */
export interface EmpleadoNuevo {
  cedula: string;
  nombre: string;
  area: string;
  cargo: string;
  salarioIntegral: string;
  fechaIngreso: string;
}

/**
 * Lo que se puede modificar de un empleado: la cédula, que lo identifica en la empresa, no.
 *
 * Diagramas: clases (21), caja «type» EmpleadoCambios, fila «Alias de tipo», columna «Empleados
 *   (CU-03)».
 */
export type EmpleadoCambios = Partial<Omit<EmpleadoNuevo, 'cedula'>>;
/**
 * Nombre de un campo del empleado que se puede modificar: cualquiera menos la cédula.
 *
 * Diagramas: clases (21), caja «type» CampoEditable, fila «Alias de tipo», columna «Empleados
 *   (CU-03)».
 */
type CampoEditable = keyof EmpleadoCambios;

/** Campos que se comparan para saber si una modificación realmente cambia algo. */
const CAMPOS_EDITABLES: CampoEditable[] = [
  'nombre',
  'area',
  'cargo',
  'salarioIntegral',
  'fechaIngreso',
];

/**
 * Filtros del listado (RF-EML-01): búsqueda por cédula o nombre, área exacta y estado.
 *
 * Diagramas: clases (21), caja FiltrosEmpleados, fila «Datos de entrada y salida (DTO)», columna
 *   «Empleados (CU-03)».
 */
export interface FiltrosEmpleados {
  buscar?: string;
  area?: string;
  activo?: boolean;
}

/** Restricción UNIQUE (empresa_id, cedula) de `empleado`. */
const RESTRICCION_CEDULA = 'empleado_empresa_id_cedula_key';
/** `numeric field overflow`: un número no cabe en su columna NUMERIC. */
const DESBORDE_NUMERICO = '22003';

/**
 * Una cédula repetida en la misma empresa es un 409; cualquier otro error se relanza tal cual.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:301 (registrar)
 * Diagramas: clases (21), caja «utility» servicio-gestion-empleados, fila «Funciones de apoyo»,
 *   columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
 */
function traducirCedulaDuplicada(err: unknown): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr?.code === '23505' && pgErr.constraint === RESTRICCION_CEDULA) {
    throw new ErrorHttp(409, 'DUPLICADO', 'Ya existe un empleado con esa cédula en la empresa');
  }
  throw err;
}

/**
 * La garantía crece con la antigüedad: un salario enorme con una fecha de ingreso muy antigua
 * puede no caber en `NUMERIC(14,2)`. Se responde como un dato inválido y no como un error interno.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:301 (registrar)
 *   Antes:   backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:371 (modificar)
 * Diagramas: clases (21), caja «utility» servicio-gestion-empleados, fila «Funciones de apoyo»,
 *   columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
 */
function traducirDesbordeDeSaldo(err: unknown): never {
  if ((err as { code?: string })?.code === DESBORDE_NUMERICO) {
    throw new ErrorHttp(400, 'VALIDACION', 'Datos de entrada inválidos', [
      {
        campo: 'salarioIntegral',
        mensaje:
          'El salario integral es demasiado alto para esa fecha de ingreso: la garantía acumulada no cabe en el sistema',
      },
    ]);
  }
  throw err;
}

/**
 * Campos que de verdad cambian: un valor igual al guardado no es una modificación.
 *
 * Secuencia: [EMP-06.22] recorrido «Guardar los cambios del empleado» (PUT /api/empleados/:id),
 *   paso 22 de 34.
 *   Historia Modificar empleado (Gestión de empleados, segundo Sprint).
 *   Antes:   EMP-06.21 backend/src/modules/empleados/datos/filas.ts:48 (aEmpleado)
 *   Después: EMP-06.23 backend/src/modules/empleados/dominio/calculo.ts:62 (aCentimos)
 * Diagramas: clases (21), caja «utility» servicio-gestion-empleados, fila «Funciones de apoyo»,
 *   columna «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
 */
function camposModificados(actual: Empleado, cambios: EmpleadoCambios): CampoEditable[] {
  return CAMPOS_EDITABLES.filter((campo) => {
    const nuevo = cambios[campo];
    if (nuevo === undefined) return false;
    // Los montos se comparan en céntimos: "0400.00" y "400.00" son el mismo salario.
    return campo === 'salarioIntegral'
      ? aCentimos(nuevo) !== aCentimos(actual.salarioIntegral)
      : nuevo !== actual[campo];
  });
}

/**
 * Lo mínimo que las rutas necesitan saber de un empleado ya autorizado.
 *
 * Diagramas: clases (21), caja EmpleadoAutorizado, fila «Datos de entrada y salida (DTO)», columna
 *   «Empleados (CU-03)».
 */
export interface EmpleadoAutorizado {
  id: string;
  empresa_id: string;
}

/**
 * Registro, modificación, desactivación y consulta de empleados (UC-03.1, RF-EML-01 a RF-EML-04).
 * Cada operación recibe al usuario autenticado: la empresa sale siempre de su token
 * (`empresaDelUsuario`), nunca de la URL ni del cuerpo de la petición (RN-13).
 *
 * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
 *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
 */
export class ServicioGestionEmpleados {
  /**
   * Recibe el contexto del módulo de empleados (base de datos y servicios de los otros módulos) y
   * un reloj que por defecto da la fecha actual.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/src/modules/empleados/rutas/rutas-empleados.ts:35 (crearRutasEmpleados)
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  constructor(
    private readonly ctx: ContextoEmpleados,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /**
   * Empleados de la empresa del usuario, por nombre. Solo RRHH llega hasta aquí (ver las rutas).
   *
   * Secuencia: [EMP-03.08] recorrido «Listar los empleados» (GET /api/empleados), paso 8 de 12.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-03.07 backend/src/shared/http/paginacion.ts:47 (leerPaginacion)
   *   Después: EMP-03.09 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  async listar(
    usuario: UsuarioAutenticado,
    filtros: FiltrosEmpleados,
    p: Paginacion & { offset: number },
  ): Promise<Paginado<Empleado>> {
    // El WHERE siempre parte de la empresa del usuario (RN-13); cada filtro agrega un parámetro numerado.
    const condiciones = ['empresa_id = $1'];
    const params: unknown[] = [empresaDelUsuario(usuario)];
    if (filtros.buscar) {
      // Sin distinguir mayúsculas y con los comodines del usuario como texto literal.
      params.push(`%${escaparComodines(filtros.buscar)}%`);
      const i = params.length;
      condiciones.push(`(cedula ILIKE $${i} ESCAPE '\\' OR nombre ILIKE $${i} ESCAPE '\\')`);
    }
    if (filtros.area !== undefined) {
      params.push(filtros.area);
      condiciones.push(`area = $${params.length}`);
    }
    if (filtros.activo !== undefined) {
      params.push(filtros.activo);
      condiciones.push(`activo = $${params.length}`);
    }
    const donde = condiciones.join(' AND ');

    // El total se cuenta aparte: una página que se pasa del final igual informa cuántos hay.
    const [pagina, total] = await Promise.all([
      this.ctx.db.query<FilaEmpleado>(
        `SELECT ${COLUMNAS_EMPLEADO} FROM empleado
          WHERE ${donde}
          ORDER BY nombre, id
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, p.tamanoPagina, p.offset],
      ),
      this.ctx.db.query<{ total: string }>(
        `SELECT count(*) AS total FROM empleado WHERE ${donde}`,
        params,
      ),
    ]);
    return paginar(pagina.rows.map(aEmpleado), Number(total.rows[0].total), p);
  }

  /**
   * Carga el empleado de la URL y comprueba que el usuario pueda verlo:
   * - id mal formado o empleado inexistente → 404;
   * - empleado de otra empresa → 403 (RN-13, caso "Aislamiento" de la sección 9.1);
   * - un EMPLEADO que pide a otro distinto de sí mismo → 403 (RF-EML-04).
   * La empresa se toma siempre del token del usuario, nunca de la URL.
   *
   * Secuencia: [EMP-04.10] recorrido «Ver los datos de un empleado» (GET /api/empleados/:id), paso
   *   10 de 12.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-04.09 backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:277 (obtener)
   *   Después: EMP-04.11 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   *   También es [EMP-05.07] «Ver el saldo disponible del empleado»; [EMP-06.11] «Guardar los
   *     cambios del empleado»; [EMP-07.11] «Desactivar al empleado».
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  async cargarEmpleadoAutorizado(
    usuario: UsuarioAutenticado,
    empleadoId: string,
  ): Promise<EmpleadoAutorizado> {
    if (!esUuid(empleadoId)) throw noEncontrado('Empleado no encontrado');
    const { rows } = await this.ctx.db.query<EmpleadoAutorizado>(
      'SELECT id, empresa_id FROM empleado WHERE id = $1',
      [empleadoId],
    );
    // Se busca solo por id para distinguir "no existe" (404) de "es de otra empresa" (403).
    const empleado = rows[0];
    if (!empleado) throw noEncontrado('Empleado no encontrado');
    if (empleado.empresa_id !== empresaDelUsuario(usuario)) throw accesoDenegado();
    if (usuario.rol === 'EMPLEADO' && usuario.empleadoId !== empleado.id) {
      throw accesoDenegado('Solo puedes consultar tus propios datos');
    }
    return empleado;
  }

  /**
   * RRHH consulta a cualquiera de su empresa; el empleado, solo a sí mismo (RF-EML-04).
   *
   * Secuencia: [EMP-04.09] recorrido «Ver los datos de un empleado» (GET /api/empleados/:id), paso
   *   9 de 12.
   *   Historia Consultar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-04.08 backend/src/shared/http/ids.ts:29 (esUuid)
   *   Después: EMP-04.10 backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247 (cargarEmpleadoAutorizado)
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  async obtener(usuario: UsuarioAutenticado, empleadoId: string): Promise<Empleado> {
    const empleado = await this.cargarEmpleadoAutorizado(usuario, empleadoId);
    // Doble filtro por id y empresa, aunque la autorización ya se verificó.
    const { rows } = await this.ctx.db.query<FilaEmpleado>(
      `SELECT ${COLUMNAS_EMPLEADO} FROM empleado WHERE id = $1 AND empresa_id = $2`,
      [empleado.id, empresaDelUsuario(usuario)],
    );
    if (!rows[0]) throw noEncontrado('Empleado no encontrado');
    return aEmpleado(rows[0]);
  }

  /**
   * Registra al empleado y calcula su saldo inicial (UC-03.1 y UC-03.3) en una sola transacción:
   * el empleado, el saldo de cada tipo activo de prestaciones y la auditoría quedan juntos o
   * no queda nada. Cédula repetida en la misma empresa → 409; en otra empresa sí se permite.
   *
   * Secuencia: [EMP-01.07] recorrido «Registrar al empleado» (POST /api/empleados), paso 7 de 28.
   *   Historia Registrar empleado (Gestión de empleados, primer Sprint). Diagrama de secuencia 10,
   *     mensaje 12.
   *   Antes:   EMP-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   *   Después: EMP-01.08 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  async registrar(usuario: UsuarioAutenticado, datos: EmpleadoNuevo): Promise<Empleado> {
    const empresaId = empresaDelUsuario(usuario);
    // Los tipos de CU-02 se consultan antes de abrir la transacción: no se retiene una
    // conexión de la base mientras otro módulo responde.
    const tipos = await this.tiposConSaldo(empresaId);
    const hoy = hoyEnCaracas(this.ahora());

    // Todo el alta va en una transacción: empleado, saldos y auditoría se guardan juntos o ninguno.
    return enTransaccion(this.ctx.db, async (c) => {
      const { rows } = await c
        .query<FilaEmpleado>(
          `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNAS_EMPLEADO}`,
          [
            empresaId,
            datos.cedula,
            datos.nombre,
            datos.area,
            datos.cargo,
            datos.salarioIntegral,
            datos.fechaIngreso,
          ],
        )
        .catch(traducirCedulaDuplicada);
      // Un saldo por cada tipo de anticipo activo con saldo, para que CU-01 pueda usarlo desde el primer día.
      const empleado = aEmpleado(rows[0]);

      // Empleado nuevo: nada pagado ni comprometido todavía (los montos van en "0.00").
      for (const tipo of tipos) {
        await guardarSaldo(c, {
          empresaId,
          empleado,
          tipoId: tipo.id,
          topePorcentaje: tipo.topePorcentaje,
          hoy,
        });
      }

      // Antes del COMMIT: si la auditoría falla, se revierte el alta (RF-EMR-06).
      await this.ctx.deps.empresas.registrarAuditoria({
        empresaId,
        usuarioId: usuario.id,
        accion: 'EMPLEADO_REGISTRADO',
        entidad: 'empleado',
        entidadId: empleado.id,
        detalle: { tiposConSaldo: tipos.map((t) => t.id) },
      });
      return empleado;
    }).catch(traducirDesbordeDeSaldo);
  }

  /**
   * Modifica los datos del empleado (RRHH). Un empleado inactivo no se modifica (409). Si cambia
   * el salario o la fecha de ingreso, el saldo se recalcula en la misma transacción con lo
   * pagado y lo comprometido reales de CU-01 (UC-03.3). Sin cambios reales no se escribe nada.
   */
  // [HU 5 SPRINT 2: MODIFICAR EMPLEADO - PASO 4 SERVICIO, RECÁLCULO LOTTT Y TRANSACCIÓN SQL]
  // Viene de `PUT /api/empleados/:id` en `rutas/rutas-empleados.ts`.
  // 1. `cargarEmpleadoAutorizado` verifica que exista y sea de la empresa del token (RN-13).
  // 2. Si cambió salario o ingreso, pide antes de la transacción los tipos activos a CU-02 y `montosPorEmpleado` a CU-01.
  // 3. Abre `enTransaccion`, bloquea con `FOR NO KEY UPDATE` y ejecuta `UPDATE empleado SET ...`.
  // 4. Si cambió salario o ingreso, llama a `guardarSaldo` (`datos/saldos.ts` + `dominio/calculo.ts`) que recalcula garantía (Art. 142 LOTTT) y tope 75% (Art. 144 LOTTT) en `saldo_disponible`.
  // 5. Audita `EMPLEADO_MODIFICADO` en CU-02 dentro de la transacción y REGRESA el `Empleado` -> `FormularioEmpleado.tsx` y `GestionEmpleados.tsx`.
  // Secuencia: [EMP-06.09] recorrido «Guardar los cambios del empleado» (PUT /api/empleados/:id),
  //   paso 9 de 34.
  //   Historia Modificar empleado (Gestión de empleados, segundo Sprint).
  //   Antes:   EMP-06.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: EMP-06.10 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
  // Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
  async modificar(
    usuario: UsuarioAutenticado,
    empleadoId: string,
    cambios: EmpleadoCambios,
  ): Promise<Empleado> {
    const empresaId = empresaDelUsuario(usuario);
    const autorizado = await this.cargarEmpleadoAutorizado(usuario, empleadoId);
    // Lo que piden otros módulos (tipos de CU-02, montos de CU-01) se consulta antes de abrir la
    // transacción, igual que en el alta.
    // Solo un cambio de salario o de fecha de ingreso altera el saldo.
    const tocaElSaldo = cambios.salarioIntegral !== undefined || cambios.fechaIngreso !== undefined;
    const montos = tocaElSaldo ? await this.montosPorTipo(empresaId, autorizado.id) : [];
    const hoy = hoyEnCaracas(this.ahora());

    return enTransaccion(this.ctx.db, async (c) => {
      // Bloquea la fila contra otra modificación o desactivación a la vez, sin frenar a CU-01,
      // que solo la referencia por clave foránea (por eso NO KEY).
      const { rows } = await c.query<FilaEmpleado>(
        `SELECT ${COLUMNAS_EMPLEADO} FROM empleado
          WHERE id = $1 AND empresa_id = $2 FOR NO KEY UPDATE`,
        [autorizado.id, empresaId],
      );
      if (!rows[0]) throw noEncontrado('Empleado no encontrado');
      const antes = aEmpleado(rows[0]);
      if (!antes.activo) {
        throw new ErrorHttp(
          409,
          'EMPLEADO_INACTIVO',
          'El empleado está inactivo: no se puede modificar',
        );
      }

      // Sin cambios reales no se escribe ni se audita nada.
      const campos = camposModificados(antes, cambios);
      if (campos.length === 0) return antes;

      // COALESCE conserva el valor actual cuando el campo no viene en la petición (null).
      const actualizado = await c.query<FilaEmpleado>(
        `UPDATE empleado SET
           nombre = COALESCE($3, nombre),
           area = COALESCE($4, area),
           cargo = COALESCE($5, cargo),
           salario_integral = COALESCE($6::numeric, salario_integral),
           fecha_ingreso = COALESCE($7::date, fecha_ingreso)
         WHERE id = $1 AND empresa_id = $2
         RETURNING ${COLUMNAS_EMPLEADO}`,
        [
          antes.id,
          empresaId,
          cambios.nombre ?? null,
          cambios.area ?? null,
          cambios.cargo ?? null,
          cambios.salarioIntegral ?? null,
          cambios.fechaIngreso ?? null,
        ],
      );
      const empleado = aEmpleado(actualizado.rows[0]);

      // Recalcula con lo pagado y comprometido leídos de CU-01 antes de abrir la transacción.
      const recalcula = campos.includes('salarioIntegral') || campos.includes('fechaIngreso');
      if (recalcula) {
        for (const { tipo, montos: m } of montos) {
          await guardarSaldo(c, {
            empresaId,
            empleado,
            tipoId: tipo.id,
            topePorcentaje: tipo.topePorcentaje,
            pagado: m.pagado,
            comprometido: m.comprometido,
            hoy,
          });
        }
      }

      // El detalle lleva solo los nombres de los campos: el salario no se copia a la auditoría.
      await this.ctx.deps.empresas.registrarAuditoria({
        empresaId,
        usuarioId: usuario.id,
        accion: 'EMPLEADO_MODIFICADO',
        entidad: 'empleado',
        entidadId: empleado.id,
        detalle: { campos, saldoRecalculado: recalcula },
      });
      return empleado;
    }).catch(traducirDesbordeDeSaldo);
  }

  /**
   * Eliminar = desactivar (RN-14): solo cambia `activo`; las solicitudes, los saldos y las cuentas
   * del empleado no se tocan. Es idempotente: desactivar a quien ya está inactivo responde igual
   * y no repite la auditoría.
   */
  // [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 4 SERVICIO, BAJA LÓGICA SQL Y AUDITORÍA]
  // Viene de `DELETE /api/empleados/:id` en `rutas/rutas-empleados.ts`.
  // 1. Verifica autorización y empresa del token (`cargarEmpleadoAutorizado`).
  // 2. En transacción, ejecuta baja lógica `UPDATE empleado SET activo = FALSE` (conserva historial, solicitudes y saldos, RN-14).
  // 3. Audita `EMPLEADO_DESACTIVADO` en CU-02 y REGRESA 204 -> `GestionEmpleados.tsx` actualiza la tabla.
  // Secuencia: [EMP-07.09] recorrido «Desactivar al empleado» (DELETE /api/empleados/:id), paso 9
  //   de 14.
  //   Historia Eliminar empleado (Gestión de empleados, segundo Sprint).
  //   Antes:   EMP-07.08 backend/src/shared/http/ids.ts:29 (esUuid)
  //   Después: EMP-07.10 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
  // Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
  //   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
  async desactivar(usuario: UsuarioAutenticado, empleadoId: string): Promise<void> {
    const empresaId = empresaDelUsuario(usuario);
    const empleado = await this.cargarEmpleadoAutorizado(usuario, empleadoId);

    await enTransaccion(this.ctx.db, async (c) => {
      const { rowCount } = await c.query(
        `UPDATE empleado SET activo = FALSE WHERE id = $1 AND empresa_id = $2 AND activo`,
        [empleado.id, empresaId],
      );
      // Ya estaba inactivo: no hay nada que cambiar ni que auditar (operación idempotente).
      if (rowCount === 0) return;
      await this.ctx.deps.empresas.registrarAuditoria({
        empresaId,
        usuarioId: usuario.id,
        accion: 'EMPLEADO_DESACTIVADO',
        entidad: 'empleado',
        entidadId: empleado.id,
        detalle: { campos: ['activo'] },
      });
    });
  }

  /**
   * Lo pagado y lo comprometido (CU-01) del empleado en cada tipo que tiene saldo.
   *
   * Secuencia: [EMP-06.12] recorrido «Guardar los cambios del empleado» (PUT /api/empleados/:id),
   *   paso 12 de 34.
   *   Historia Modificar empleado (Gestión de empleados, segundo Sprint).
   *   Antes:   EMP-06.11 backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247 (cargarEmpleadoAutorizado)
   *   Después: EMP-06.13 backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:529 (tiposConSaldo)
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  private async montosPorTipo(empresaId: string, empleadoId: string) {
    const tipos = await this.tiposConSaldo(empresaId);
    return Promise.all(
      tipos.map(async (tipo) => ({
        tipo,
        montos: await this.ctx.deps.solicitudes.montosPorEmpleado(empresaId, empleadoId, tipo.id),
      })),
    );
  }

  /**
   * Tipos de anticipo de la empresa que tienen saldo: los activos de prestaciones (RN-01 a RN-03).
   *
   * Secuencia: [EMP-01.09] recorrido «Registrar al empleado» (POST /api/empleados), paso 9 de 28.
   *   Historia Registrar empleado (Gestión de empleados, primer Sprint).
   *   Antes:   EMP-01.08 backend/src/shared/middleware/autenticacion.ts:188 (empresaDelUsuario)
   *   Después: EMP-01.10 backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134 (listarTiposAnticipo)
   *   También es [EMP-06.13] «Guardar los cambios del empleado».
   * Diagramas: clases (21), caja «control» ServicioGestionEmpleados, fila «Servicios», columna
   *   «Empleados (CU-03)»; componentes (33), empleados/servicios (src > modules > empleados).
   */
  private async tiposConSaldo(empresaId: string): Promise<TipoDeAnticipo[]> {
    const tipos = await this.ctx.deps.empresas.listarTiposAnticipo(empresaId);
    return tipos.filter((t) => t.activo && tieneSaldo(t));
  }
}
