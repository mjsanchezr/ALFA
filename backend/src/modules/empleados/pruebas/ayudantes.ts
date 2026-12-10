/**
 * Ayudantes de las pruebas de integración de empleados: la aplicación completa con los servicios
 * reales sobre una base temporal, la fecha congelada y la inserción de empleados y solicitudes.
 *
 * Qué prueba: shared/src/index.ts, backend/src/app.ts, backend/src/dependencias.ts,
 *   backend/src/modules/empleados/index.ts, backend/src/modules/empresas/index.ts,
 *   backend/src/modules/solicitudes/index.ts.
 * Diagramas: componentes (33), empleados/pruebas (src > modules > empleados).
 */
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import request from 'supertest';
import type { EstadoSolicitud } from '@alfa/shared';
import { crearApp } from '../../../app';
import { crearDependencias, type Dependencias } from '../../../dependencias';
import { ServicioEmpleadosPg } from '..';
import { ServicioEmpresasPg, type ServicioEmpresas } from '../../empresas';
import { AlmacenMemoria, ServicioSolicitudesPg } from '../../solicitudes';
import { env } from '../../../../tests/ayudantes';
import { correoFalso, tokenDe, type UsuarioPrueba } from '../../../../tests/ayudantes-bd';

/**
 * Ayudantes de las pruebas de integración de CU-03: la aplicación completa con los tres
 * servicios reales (CU-01, CU-02 y CU-03) sobre la misma base temporal.
 */

/** Día de la prueba: 30-sep-2026 (zona de Caracas). Con él, 12 meses de servicio = 4 trimestres. */
export const HOY = '2026-09-30';
const MEDIODIA_CARACAS = new Date(`${HOY}T12:00:00-04:00`);

// Solo se congela `Date`: los temporizadores reales siguen funcionando (pg los necesita).
const NO_FALSEAR = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;

/** Fija "hoy" en HOY para que los saldos de las pruebas no cambien con el calendario. */
export function congelarFecha(): void {
  jest.useFakeTimers({ now: MEDIODIA_CARACAS, doNotFake: [...NO_FALSEAR] });
}

/** Devuelve el reloj real; se llama al terminar cada suite que congeló la fecha. */
export function descongelarFecha(): void {
  jest.useRealTimers();
}

/** Datos opcionales al crear un empleado de prueba; lo que falte toma el valor de GARANTIA_1000. */
export interface DatosEmpleado {
  salario?: string;
  fechaIngreso?: string;
  activo?: boolean;
}

/** Garantía 1000,00 el día HOY: salario 500,00 y 12 meses exactos (4 trimestres = 60 días). */
export const GARANTIA_1000 = { salario: '500.00', fechaIngreso: '2025-09-30' } as const;

/** Inserta un empleado por SQL con cédula aleatoria y devuelve su id. */
export async function crearEmpleado(
  pool: Pool,
  empresaId: string,
  datos: DatosEmpleado = {},
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso, activo)
     VALUES ($1, $2, 'Luisa Rojas', 'Finanzas', 'Contadora', $3, $4, $5) RETURNING id`,
    [
      empresaId,
      `V-${randomUUID().slice(0, 8)}`,
      datos.salario ?? GARANTIA_1000.salario,
      datos.fechaIngreso ?? GARANTIA_1000.fechaIngreso,
      datos.activo ?? true,
    ],
  );
  return rows[0].id;
}

/** Inserta una solicitud directamente por SQL en el estado indicado. */
export async function insertarSolicitud(
  pool: Pool,
  d: {
    empresaId: string;
    empleadoId: string;
    tipoId: string;
    estado: EstadoSolicitud;
    monto: string;
  },
): Promise<void> {
  await pool.query(
    `INSERT INTO solicitud_anticipo
       (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable, estado, motivo_rechazo)
     VALUES ($1, $2, $3, 'SALUD', $4, $4, $5, $6)`,
    [
      d.empresaId,
      d.empleadoId,
      d.tipoId,
      d.monto,
      d.estado,
      d.estado === 'RECHAZADA' ? 'Presupuesto ilegible' : null,
    ],
  );
}

/** Lee de la base los saldos guardados de un empleado, para comprobar lo que quedó en `saldo_disponible`. */
export async function filasDeSaldo(pool: Pool, empleadoId: string) {
  const { rows } = await pool.query<{
    tipo_id: string;
    garantia_acumulada: string;
    tope: string;
    monto_anticipado: string;
    monto_comprometido: string;
    monto_disponible: string;
  }>(
    `SELECT tipo_id, garantia_acumulada, tope, monto_anticipado, monto_comprometido, monto_disponible
       FROM saldo_disponible WHERE empleado_id = $1`,
    [empleadoId],
  );
  return rows;
}

/**
 * La API completa con CU-01, CU-02 y CU-03 reales, todos sobre `pool`. `empresas` permite
 * reemplazar el servicio de CU-02 (por ejemplo, para probar que una auditoría caída revierte).
 */
export function appCu03(
  pool: Pool,
  ahora: () => Date = () => new Date(),
  empresas: ServicioEmpresas = new ServicioEmpresasPg(pool),
) {
  const empleados = new ServicioEmpleadosPg(pool, () => deps, ahora);
  const deps: Dependencias = crearDependencias({
    empresas,
    empleados,
    solicitudes: new ServicioSolicitudesPg(pool),
  });
  const app = crearApp(env, deps, {
    db: pool,
    correo: correoFalso().enviador,
    almacen: new AlmacenMemoria(),
  });
  // `como(usuario)` devuelve un cliente HTTP que actúa con el token de ese usuario.
  const como = (u: UsuarioPrueba) => {
    const auth = { Authorization: `Bearer ${tokenDe(u)}` };
    return {
      get: (url: string) => request(app).get(`/api${url}`).set(auth),
      post: (url: string, body?: object) => request(app).post(`/api${url}`).set(auth).send(body),
      put: (url: string, body?: object) => request(app).put(`/api${url}`).set(auth).send(body),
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
  return { app, deps, empleados, como };
}
