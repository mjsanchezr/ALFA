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

export interface EmpresaNueva {
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  moneda: string;
  adminRrhh: { email: string };
}

export type EmpresaCambios = Partial<Pick<Empresa, 'nombre' | 'perfil' | 'moneda'>>;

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

const reglaDeNegocio = (codigo: string, mensaje: string) => new ErrorHttp(400, codigo, mensaje);

const mismosElementos = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Registro, modificación, desactivación y consulta de empresas (UC-02.1, RF-EMR-01/02). */
export class ServicioGestionEmpresas {
  private readonly auth: ServicioAutenticacion;

  constructor(private readonly ctx: ContextoEmpresas) {
    this.auth = new ServicioAutenticacion(ctx);
  }

  async listar(p: Paginacion & { offset: number }, activa?: boolean): Promise<Paginado<Empresa>> {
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

    this.auth.enviarEnlaceCuentaNueva(adminId, datos.adminRrhh.email, hash);
    return empresa;
  }

  async modificar(
    id: string,
    cambios: EmpresaCambios,
    actor: UsuarioAutenticado,
  ): Promise<Empresa> {
    return enTransaccion(this.ctx.db, async (c) => {
      const antes = await this.obtener(id, c);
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
  async desactivar(id: string, actor: UsuarioAutenticado): Promise<void> {
    await enTransaccion(this.ctx.db, async (c) => {
      const empresa = await this.obtener(id, c);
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
  async configurarTipos(
    empresaId: string,
    config: TipoConfig[],
    actor: UsuarioAutenticado,
  ): Promise<TipoDeAnticipo[]> {
    const codigos = config.map((t) => t.codigo);
    if (new Set(codigos).size !== codigos.length) {
      throw reglaDeNegocio('TIPO_DUPLICADO', 'Cada tipo de anticipo puede aparecer una sola vez');
    }
    for (const t of config) this.validarTipo(t);

    return enTransaccion(this.ctx.db, async (c) => {
      const antes = await this.listarTipos(empresaId, c);
      for (const t of config) {
        const def = CATALOGO_TIPOS[t.codigo];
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
