/**
 * Capa de servicios (reglas de negocio) de CU-02 para la gestión de empresas: registro,
 * modificación, desactivación y configuración de tipos de anticipo. Solo ADMIN_PLATAFORMA las
 * ejecuta (el rol se exige en las rutas). Cada cambio se audita dentro de su transacción.
 */
import {
  CANALES_NOTIFICACION,
  CAUSALES_PRESTACIONES,
  DESTINATARIOS_POR_DEFECTO,
  EVENTOS_DOMINIO,
  SOPORTES_REQUERIDOS_PRESTACIONES,
  type CodigoTipoAnticipo,
  type Empresa,
  type Paginado,
  type PerfilEmpresa,
  type ReglaDeNotificacion,
  type TipoDeAnticipo,
  type TipoSoporte,
} from '@alfa/shared';
import { ErrorHttp, noEncontrado } from '../../../shared/http/errores';
import { paginar, type Paginacion } from '../../../shared/http/paginacion';
import type { UsuarioAutenticado } from '../../../shared/middleware/autenticacion';
import { registrarAuditoria } from '../datos/auditoria';
import { hashInutilizable } from '../dominio/claves';
import { enTransaccion, type Consultor } from '../../../shared/db/transaccion';
import type { ContextoEmpresas } from '../contexto';
import { traducirDuplicado } from '../datos/duplicados';
import {
  aEmpresa,
  aRegla,
  aTipo,
  COLUMNAS_EMPRESA,
  COLUMNAS_TIPO,
  type FilaEmpresa,
  type FilaRegla,
  type FilaTipo,
} from '../datos/filas';
import { ServicioAutenticacion } from './servicio-autenticacion';

/** Datos para registrar una empresa y su primer Administrador de RRHH. */
export interface EmpresaNueva {
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  adminRrhh: { email: string };
}

/** Campos de la empresa que se pueden modificar. */
export type EmpresaCambios = Partial<Pick<Empresa, 'nombre' | 'perfil' | 'moneda'>>;

/** Configuración deseada de un tipo de anticipo. Los campos opcionales usan los valores por defecto del catálogo. */
export interface TipoConfig {
  codigo: CodigoTipoAnticipo;
  activo: boolean;
  topeMonto?: string | null;
  causalesPermitidas?: string[];
  soportesRequeridos?: TipoSoporte[];
}

/** Valores por defecto de cada tipo de anticipo (RF-EMR-02, RN-06, RN-07, RN-11). */
const CATALOGO_TIPOS: Record<
  CodigoTipoAnticipo,
  {
    nombre: string;
    baseLegal: string | null;
    topePorcentaje: string | null;
    soportes: TipoSoporte[];
  }
> = {
  PRESTACIONES: {
    nombre: 'Anticipo de prestaciones sociales',
    baseLegal: 'Art. 144 LOTTT',
    topePorcentaje: '75.00',
    soportes: [...SOPORTES_REQUERIDOS_PRESTACIONES],
  },
  JORNADA_EXTENDIDA: {
    nombre: 'Reembolso por jornada extendida',
    baseLegal: null,
    topePorcentaje: null,
    soportes: ['FACTURA'],
  },
  VIATICOS: {
    nombre: 'Anticipo de viáticos',
    baseLegal: null,
    topePorcentaje: null,
    soportes: ['PRESUPUESTO'],
  },
};

/** Error 400 con un código propio para una regla de negocio incumplida. */
const reglaDeNegocio = (codigo: string, mensaje: string) => new ErrorHttp(400, codigo, mensaje);

/** true si ambas listas tienen los mismos elementos, sin importar el orden. */
const mismosElementos = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Registro, modificación, desactivación y consulta de empresas (UC-02.1, RF-EMR-01/02). */
export class ServicioGestionEmpresas {
  private readonly auth: ServicioAutenticacion;

  constructor(private readonly ctx: ContextoEmpresas) {
    this.auth = new ServicioAutenticacion(ctx);
  }

  /** Lista paginada de empresas, con filtro opcional por estado. `count(*) OVER ()` trae el total en la misma consulta. */
  async listar(p: Paginacion & { offset: number }, activa?: boolean): Promise<Paginado<Empresa>> {
    // Los parámetros $1 y $2 son paginación; el filtro por estado, si existe, usa $3.
    const filtro = activa === undefined ? '' : 'WHERE activa = $3';
    const params: unknown[] = [p.tamanoPagina, p.offset];
    if (activa !== undefined) params.push(activa);
    const { rows } = await this.ctx.db.query<FilaEmpresa & { total: string }>(
      `SELECT ${COLUMNAS_EMPRESA}, count(*) OVER () AS total
         FROM empresa ${filtro}
        ORDER BY nombre, id
        LIMIT $1 OFFSET $2`,
      params,
    );
    return paginar(rows.map(aEmpresa), Number(rows[0]?.total ?? 0), p);
  }

  /** Empresa por id; con `db` puede leerse dentro de una transacción. @throws 404 si no existe. */
  async obtener(id: string, db: Consultor = this.ctx.db): Promise<Empresa> {
    const { rows } = await db.query<FilaEmpresa>(
      `SELECT ${COLUMNAS_EMPRESA} FROM empresa WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw noEncontrado('Empresa no encontrada');
    return aEmpresa(rows[0]);
  }

  /**
   * Crea la empresa con su configuración por defecto en una sola transacción:
   * tipo "prestaciones sociales", reglas de aviso según el perfil (RN-10) y el
   * primer Administrador de RRHH, que recibe un correo para definir su clave.
   */
  async registrar(datos: EmpresaNueva, actor: UsuarioAutenticado): Promise<Empresa> {
    // Clave aleatoria que nadie conoce: el administrador define la suya con el enlace del correo.
    const hash = await hashInutilizable();
    const { empresa, adminId } = await enTransaccion(this.ctx.db, async (c) => {
      const { rows } = await c
        .query<FilaEmpresa>(
          `INSERT INTO empresa (nombre, rif, perfil, moneda) VALUES ($1, $2, $3, $4)
           RETURNING ${COLUMNAS_EMPRESA}`,
          [datos.nombre, datos.rif, datos.perfil, datos.moneda],
        )
        .catch(traducirDuplicado);
      const empresa = aEmpresa(rows[0]);

      // El tipo de anticipo de prestaciones (Art. 144 LOTTT, tope 75 %) siempre existe desde el inicio.
      const prestaciones = CATALOGO_TIPOS.PRESTACIONES;
      await c.query(
        `INSERT INTO tipo_anticipo
           (empresa_id, codigo, nombre, base_legal, tope_porcentaje, causales_permitidas, soportes_requeridos)
         VALUES ($1, 'PRESTACIONES', $2, $3, $4, $5, $6::tipo_soporte[])`,
        [
          empresa.id,
          prestaciones.nombre,
          prestaciones.baseLegal,
          prestaciones.topePorcentaje,
          [...CAUSALES_PRESTACIONES],
          prestaciones.soportes,
        ],
      );

      // Reglas de aviso por defecto según el perfil de la empresa (RN-10): cada destinatario recibe aviso en la app y por correo.
      for (const evento of EVENTOS_DOMINIO) {
        for (const rol of DESTINATARIOS_POR_DEFECTO[empresa.perfil][evento]) {
          for (const canal of CANALES_NOTIFICACION) {
            await c.query(
              `INSERT INTO regla_notificacion (empresa_id, evento, rol_destinatario, canal)
               VALUES ($1, $2, $3, $4)`,
              [empresa.id, evento, rol, canal],
            );
          }
        }
      }

      // Primer Administrador de RRHH de la empresa.
      const admin = await c
        .query<{ id: string }>(
          `INSERT INTO usuario (empresa_id, email, hash_clave, rol)
           VALUES ($1, $2, $3, 'ADMIN_RRHH') RETURNING id`,
          [empresa.id, datos.adminRrhh.email, hash],
        )
        .catch(traducirDuplicado);

      await registrarAuditoria(c, {
        empresaId: empresa.id,
        usuarioId: actor.id,
        accion: 'EMPRESA_REGISTRADA',
        entidad: 'empresa',
        entidadId: empresa.id,
        detalle: { ...empresa, adminRrhh: datos.adminRrhh.email },
      });
      return { empresa, adminId: admin.rows[0].id };
    });

    // El correo se envía después de confirmar la transacción: así nunca se avisa de una empresa que no se creó.
    this.auth.enviarEnlaceCuentaNueva(adminId, datos.adminRrhh.email, hash);
    return empresa;
  }

  /** Actualiza nombre, perfil o moneda. Los campos ausentes no cambian; se audita el antes y el después. */
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 4 SERVICIO, TRANSACCIÓN SQL Y AUDITORÍA]
  // Viene de `PUT /api/empresas/:id` en `rutas/rutas-empresas.ts`.
  // 1. En `enTransaccion`, lee el estado `antes` (`this.obtener(id, c)`).
  // 2. Ejecuta `UPDATE empresa SET nombre..., perfil..., moneda...` en PostgreSQL.
  // 3. Audita `EMPRESA_MODIFICADA` con `{ antes, despues }` en `registro_auditoria` (`datos/auditoria.ts`).
  // 4. REGRESA la empresa actualizada -> `DetalleEmpresa.tsx` y `AdministrarEmpresas.tsx`.
  async modificar(
    id: string,
    cambios: EmpresaCambios,
    actor: UsuarioAutenticado,
  ): Promise<Empresa> {
    return enTransaccion(this.ctx.db, async (c) => {
      const antes = await this.obtener(id, c);
      // COALESCE conserva el valor actual cuando el campo no viene en los cambios.
      const { rows } = await c.query<FilaEmpresa>(
        `UPDATE empresa SET
           nombre = COALESCE($2, nombre),
           perfil = COALESCE($3::perfil_empresa, perfil),
           moneda = COALESCE($4, moneda)
         WHERE id = $1 RETURNING ${COLUMNAS_EMPRESA}`,
        [id, cambios.nombre ?? null, cambios.perfil ?? null, cambios.moneda ?? null],
      );
      const despues = aEmpresa(rows[0]);
      await registrarAuditoria(c, {
        empresaId: id,
        usuarioId: actor.id,
        accion: 'EMPRESA_MODIFICADA',
        entidad: 'empresa',
        entidadId: id,
        detalle: { antes, despues },
      });
      return despues;
    });
  }

  /** Eliminar = desactivar (RN-14): se conserva todo su historial y auditoría. */
  // [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 4 SERVICIO, BAJA LÓGICA SQL Y REVOCACIÓN]
  // Viene de `DELETE /api/empresas/:id` en `rutas/rutas-empresas.ts`.
  // 1. En `enTransaccion`, ejecuta baja lógica `UPDATE empresa SET activa = FALSE WHERE id = $1` (conserva historial, RN-14).
  // 2. Audita `EMPRESA_DESACTIVADA` en `registro_auditoria`.
  // 3. Como `usuarioHabilitado` (en `app.ts` + `servicio-autenticacion.ts`) verifica `e.activa`, ningún usuario de esa empresa puede seguir usando su token ni volver a entrar.
  // 4. REGRESA 204 -> `AdministrarEmpresas.tsx` refresca la tabla mostrando estado "Inactiva".
  async desactivar(id: string, actor: UsuarioAutenticado): Promise<void> {
    await enTransaccion(this.ctx.db, async (c) => {
      const empresa = await this.obtener(id, c);
      // Desactivar una empresa ya desactivada no hace nada ni genera auditoría.
      if (!empresa.activa) return;
      await c.query(`UPDATE empresa SET activa = FALSE WHERE id = $1`, [id]);
      await registrarAuditoria(c, {
        empresaId: id,
        usuarioId: actor.id,
        accion: 'EMPRESA_DESACTIVADA',
        entidad: 'empresa',
        entidadId: id,
      });
    });
  }

  /** Tipos de anticipo de la empresa, ordenados por código. Falla con 404 si la empresa no existe. */
  async listarTipos(empresaId: string, db: Consultor = this.ctx.db): Promise<TipoDeAnticipo[]> {
    await this.obtener(empresaId, db);
    const { rows } = await db.query<FilaTipo>(
      `SELECT ${COLUMNAS_TIPO} FROM tipo_anticipo WHERE empresa_id = $1 ORDER BY codigo`,
      [empresaId],
    );
    return rows.map(aTipo);
  }

  /**
   * Reemplaza la configuración de tipos de anticipo (RF-EMR-02).
   * - PRESTACIONES siempre existe y está activo; sus causales (RN-06) y soportes (RN-07) son fijos.
   * - JORNADA_EXTENDIDA activo exige un tope en monto (RN-11).
   * - Los tipos que no vienen en la lista quedan inactivos.
   */
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA (TIPOS) - PASO 4B SERVICIO Y SQL]
  // Viene de `PUT /api/empresas/:id/tipos-anticipo` en `rutas/rutas-empresas.ts`.
  // Valida que Prestaciones (Art. 144 LOTTT, 75%) siga activo, hace upsert en `tipo_anticipo` y audita `CAMBIO_CONFIG`.
  async configurarTipos(
    empresaId: string,
    config: TipoConfig[],
    actor: UsuarioAutenticado,
  ): Promise<TipoDeAnticipo[]> {
    // Se valida todo antes de tocar la base: el código de tipo no puede repetirse y cada tipo cumple sus reglas.
    const codigos = config.map((t) => t.codigo);
    if (new Set(codigos).size !== codigos.length) {
      throw reglaDeNegocio('TIPO_DUPLICADO', 'Cada tipo de anticipo puede aparecer una sola vez');
    }
    for (const t of config) this.validarTipo(t);

    return enTransaccion(this.ctx.db, async (c) => {
      // Se guarda el estado anterior para dejarlo en la auditoría junto al nuevo.
      const antes = await this.listarTipos(empresaId, c);
      for (const t of config) {
        // Upsert por (empresa, código): crea el tipo si no existe y si existe actualiza su configuración.
        const def = CATALOGO_TIPOS[t.codigo];
        // Prestaciones usa siempre las causales y soportes legales (RN-06, RN-07); los demás tipos, los que se configuren.
        const causales =
          t.codigo === 'PRESTACIONES' ? [...CAUSALES_PRESTACIONES] : (t.causalesPermitidas ?? []);
        const soportes =
          t.codigo === 'PRESTACIONES' ? def.soportes : (t.soportesRequeridos ?? def.soportes);
        await c.query(
          `INSERT INTO tipo_anticipo
             (empresa_id, codigo, nombre, base_legal, tope_porcentaje, tope_monto,
              causales_permitidas, soportes_requeridos, activo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::tipo_soporte[], $9)
           ON CONFLICT (empresa_id, codigo) DO UPDATE SET
             tope_monto = EXCLUDED.tope_monto,
             causales_permitidas = EXCLUDED.causales_permitidas,
             soportes_requeridos = EXCLUDED.soportes_requeridos,
             activo = EXCLUDED.activo`,
          [
            empresaId,
            t.codigo,
            def.nombre,
            def.baseLegal,
            def.topePorcentaje,
            t.topeMonto ?? null,
            causales,
            soportes,
            t.activo,
          ],
        );
      }
      // Los tipos que la lista no menciona se desactivan; prestaciones nunca (RF-EMR-02).
      await c.query(
        `UPDATE tipo_anticipo SET activo = FALSE
          WHERE empresa_id = $1 AND codigo <> 'PRESTACIONES' AND NOT (codigo::text = ANY ($2))`,
        [empresaId, codigos],
      );
      const despues = await this.listarTipos(empresaId, c);
      await registrarAuditoria(c, {
        empresaId,
        usuarioId: actor.id,
        accion: 'CAMBIO_CONFIG',
        entidad: 'tipo_anticipo',
        entidadId: empresaId,
        detalle: { antes, despues },
      });
      return despues;
    });
  }

  /** Reglas de negocio de cada tipo de anticipo. @throws ErrorHttp 400 con el código de la regla incumplida. */
  private validarTipo(t: TipoConfig): void {
    if (t.codigo === 'PRESTACIONES') {
      if (!t.activo) {
        throw reglaDeNegocio(
          'TIPO_OBLIGATORIO',
          'El anticipo de prestaciones sociales no se puede desactivar',
        );
      }
      if (t.causalesPermitidas && !mismosElementos(t.causalesPermitidas, CAUSALES_PRESTACIONES)) {
        throw reglaDeNegocio(
          'CAUSALES_FIJAS',
          'Las causales de prestaciones son las del Art. 144 LOTTT y no se pueden cambiar (RN-06)',
        );
      }
      if (
        t.soportesRequeridos &&
        !mismosElementos(t.soportesRequeridos, SOPORTES_REQUERIDOS_PRESTACIONES)
      ) {
        throw reglaDeNegocio(
          'SOPORTES_FIJOS',
          'Los soportes de prestaciones son la planilla y el presupuesto (RN-07)',
        );
      }
      if (t.topeMonto) {
        throw reglaDeNegocio(
          'TOPE_FIJO',
          'El tope de prestaciones es el 75% de la garantía (RN-02), no un monto',
        );
      }
    }
    // Un reembolso por jornada extendida activo necesita un tope en monto (RN-11).
    if (t.codigo === 'JORNADA_EXTENDIDA' && t.activo && !t.topeMonto) {
      throw reglaDeNegocio(
        'TOPE_REQUERIDO',
        'El reembolso por jornada extendida necesita un tope en monto (RN-11)',
      );
    }
  }

  /** Destinatarios por evento. La configuración (RF-EMR-07) es de la Fase 2. */
  async listarReglas(empresaId: string): Promise<ReglaDeNotificacion[]> {
    await this.obtener(empresaId);
    const { rows } = await this.ctx.db.query<FilaRegla>(
      `SELECT id, empresa_id, evento, rol_destinatario, canal FROM regla_notificacion
        WHERE empresa_id = $1 ORDER BY evento, rol_destinatario, canal`,
      [empresaId],
    );
    return rows.map(aRegla);
  }
}
