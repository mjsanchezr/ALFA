/**
 * Ayudantes de las pruebas de integración de CU-01 (solicitudes): empleados de prueba, empresas
 * con sus roles y tipo de anticipo, y una app con cliente HTTP por usuario para recorrer el flujo
 * BORRADOR a PAGADA contra PostgreSQL real.
 *
 * Qué prueba: shared/src/index.ts, backend/src/app.ts, backend/src/dependencias.ts,
 *   backend/src/modules/empleados/index.ts, backend/src/modules/empresas/index.ts,
 *   backend/src/modules/notificaciones/index.ts y 1 archivos más.
 */
import type { Pool } from 'pg';
import request from 'supertest';
import {
  CAUSALES_PRESTACIONES,
  SOPORTES_REQUERIDOS_PRESTACIONES,
  VERSION_POLITICA_DATOS,
  type Empleado,
  type PerfilEmpresa,
  type SaldoDisponible,
} from '@alfa/shared';
import { crearApp } from '../src/app';
import { crearDependencias } from '../src/dependencias';
import type { ServicioEmpleados } from '../src/modules/empleados';
import { ServicioEmpresasPg } from '../src/modules/empresas';
import { ServicioNotificacionesMock } from '../src/modules/notificaciones';
import { AlmacenMemoria, ServicioSolicitudesPg } from '../src/modules/solicitudes';
import { env } from './ayudantes';
import {
  correoFalso,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  type UsuarioPrueba,
} from './ayudantes-bd';

/** Archivos mínimos con la firma real de cada formato. */
export const ARCHIVOS = {
  pdf: Buffer.from('%PDF-1.4\n% presupuesto de prueba\n'),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]),
  texto: Buffer.from('esto no es un pdf'),
};

/**
 * Doble de prueba de CU-03: lee los empleados de la base temporal y entrega un tope
 * configurable por empleado. Por defecto, garantía 1.000,00 → tope 750,00 (sección 15.1).
 */
export class EmpleadosDePrueba implements ServicioEmpleados {
  /** Tope disponible por empleado; si no hay entrada, se usa 750,00. */
  readonly topes = new Map<string, string>();
  /** Empleados cuyo saldo se recalculó, para verificar que CU-01 lo pidió. */
  readonly recalculos: string[] = [];

  constructor(private readonly pool: Pool) {}

  async obtenerEmpleado(empresaId: string, empleadoId: string): Promise<Empleado | null> {
    const { rows } = await this.pool.query(
      `SELECT id, empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso::text, activo
         FROM empleado WHERE id = $1 AND empresa_id = $2`,
      [empleadoId, empresaId],
    );
    const f = rows[0];
    return f
      ? {
          id: f.id,
          empresaId: f.empresa_id,
          cedula: f.cedula,
          nombre: f.nombre,
          area: f.area,
          cargo: f.cargo,
          salarioIntegral: f.salario_integral,
          fechaIngreso: f.fecha_ingreso,
          activo: f.activo,
        }
      : null;
  }

  async obtenerSaldo(
    empresaId: string,
    empleadoId: string,
    tipoId: string,
  ): Promise<SaldoDisponible | null> {
    if (!(await this.obtenerEmpleado(empresaId, empleadoId))) return null;
    const tope = this.topes.get(empleadoId) ?? '750.00';
    return {
      empleadoId,
      tipoId,
      garantiaAcumulada: ((Number(tope) * 4) / 3).toFixed(2),
      tope,
      montoAnticipado: '0.00',
      montoComprometido: '0.00',
      montoDisponible: tope,
      fechaCalculo: new Date().toISOString(),
    };
  }

  async recalcularSaldo(empresaId: string, empleadoId: string, tipoId: string) {
    this.recalculos.push(empleadoId);
    return (await this.obtenerSaldo(empresaId, empleadoId, tipoId))!;
  }
}

/** Empresa de prueba con su tipo de anticipo de prestaciones y un usuario por rol de gestión. */
export interface EmpresaPrueba {
  id: string;
  tipoId: string;
  rrhh: UsuarioPrueba;
  tesoreria: UsuarioPrueba;
  finanzas: UsuarioPrueba;
}

/** Crea la empresa, su tipo PRESTACIONES (tope 75 %, Art. 144 LOTTT) y los usuarios RRHH, Tesorería y Finanzas. */
export async function prepararEmpresa(
  pool: Pool,
  perfil: PerfilEmpresa = 'GRANDE',
): Promise<EmpresaPrueba> {
  const id = await insertarEmpresa(pool, perfil);
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO tipo_anticipo (empresa_id, codigo, nombre, base_legal, tope_porcentaje, causales_permitidas, soportes_requeridos)
     VALUES ($1, 'PRESTACIONES', 'Anticipo de prestaciones sociales', 'Art. 144 LOTTT', 75, $2, $3::tipo_soporte[])
     RETURNING id`,
    [id, [...CAUSALES_PRESTACIONES], [...SOPORTES_REQUERIDOS_PRESTACIONES]],
  );
  return {
    id,
    tipoId: rows[0].id,
    rrhh: await insertarUsuario(pool, 'ADMIN_RRHH', id),
    tesoreria: await insertarUsuario(pool, 'TESORERIA', id),
    finanzas: await insertarUsuario(pool, 'FINANZAS', id),
  };
}

/** Empleado con cuenta y, por defecto, con el consentimiento aceptado. */
export async function nuevoEmpleado(
  pool: Pool,
  empresaId: string,
  conConsentimiento = true,
): Promise<UsuarioPrueba> {
  const u = await insertarUsuario(pool, 'EMPLEADO', empresaId);
  if (conConsentimiento) {
    await pool.query(`INSERT INTO consentimiento (usuario_id, version_politica) VALUES ($1, $2)`, [
      u.id,
      VERSION_POLITICA_DATOS,
    ]);
  }
  return u;
}

/**
 * App de CU-01 con servicios reales de empresas y solicitudes, empleados de prueba y
 * notificaciones simuladas. `como(usuario)` devuelve un cliente HTTP ya autenticado.
 */
export function appCu01(pool: Pool) {
  const empleados = new EmpleadosDePrueba(pool);
  const notificaciones = new ServicioNotificacionesMock();
  const almacen = new AlmacenMemoria();
  const deps = crearDependencias({
    empresas: new ServicioEmpresasPg(pool),
    empleados,
    solicitudes: new ServicioSolicitudesPg(pool),
    notificaciones,
  });
  const app = crearApp(env, deps, { db: pool, correo: correoFalso().enviador, almacen });
  // Cliente HTTP del usuario: agrega su token (Bearer) y el prefijo /api a cada petición.
  const como = (u: UsuarioPrueba) => {
    const auth = { Authorization: `Bearer ${tokenDe(u)}` };
    return {
      get: (url: string) => request(app).get(`/api${url}`).set(auth),
      post: (url: string, body?: object) => request(app).post(`/api${url}`).set(auth).send(body),
      patch: (url: string, body?: object) => request(app).patch(`/api${url}`).set(auth).send(body),
      delete: (url: string) => request(app).delete(`/api${url}`).set(auth),
      subir: (url: string, tipo: string, archivo: Buffer, nombre = 'presupuesto.pdf') =>
        request(app)
          .post(`/api${url}`)
          .set(auth)
          .field('tipo', tipo)
          .attach('archivo', archivo, nombre),
    };
  };
  return { app, deps, empleados, notificaciones, almacen, como };
}

/** Crea un borrador, adjunta el presupuesto y lo envía. Devuelve la respuesta del envío. */
export async function solicitudEnviada(
  cliente: ReturnType<ReturnType<typeof appCu01>['como']>,
  tipoId: string,
  monto: string,
  causal = 'SALUD',
) {
  const borrador = await cliente.post('/solicitudes', { tipoId, causal, montoSolicitado: monto });
  if (borrador.status !== 201) return borrador;
  await cliente.subir(`/solicitudes/${borrador.body.id}/soportes`, 'PRESUPUESTO', ARCHIVOS.pdf);
  return cliente.post(`/solicitudes/${borrador.body.id}/enviar`);
}
