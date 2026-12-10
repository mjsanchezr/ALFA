/**
 * Ayudantes de las pruebas de integración: crean una base de datos temporal ya migrada, insertan
 * empresas, empleados y usuarios de prueba y arman la aplicación con un correo falso.
 *
 * Qué prueba: shared/src/index.ts, backend/scripts/migrar.ts, backend/src/app.ts,
 *   backend/src/dependencias.ts, backend/src/modules/empresas/index.ts,
 *   backend/src/shared/middleware/autenticacion.ts.
 */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Client, Pool } from 'pg';
import type { PerfilEmpresa, Rol } from '@alfa/shared';
import { migrar } from '../scripts/migrar';
import { crearApp } from '../src/app';
import { crearDependencias, type Dependencias } from '../src/dependencias';
import type { Correo } from '../src/modules/empresas';
import { firmarToken } from '../src/shared/middleware/autenticacion';
import { env } from './ayudantes';

/**
 * Ayudantes de las pruebas de integración de CU-02: una base temporal migrada,
 * datos mínimos y una app que usa esa base y un correo falso.
 */
/** Conexión al servidor PostgreSQL desde el que se crean las bases temporales (variable DATABASE_URL). */
export const URL_BASE = process.env.DATABASE_URL;
/** `describe` que se omite (skip) si no hay DATABASE_URL, para que la suite no falle sin PostgreSQL. */
export const describirConBd = URL_BASE ? describe : describe.skip;

/** Contraseña común de todos los usuarios de prueba. */
export const CLAVE = 'Alfa2026!';
// Hash bcrypt con pocas rondas (4) para que crear usuarios sea rápido en las pruebas.
const HASH = bcrypt.hashSync(CLAVE, 4);

/** Base de datos temporal ya migrada: `pool` para consultar y `cerrar` para borrarla al terminar. */
export interface BdTemporal {
  pool: Pool;
  cerrar(): Promise<void>;
}

/** Crea una base con nombre único, le aplica las migraciones y devuelve un pool conectado a ella. */
export async function crearBdTemporal(): Promise<BdTemporal> {
  const nombre = `alfa_cu02_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new Client({ connectionString: URL_BASE });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${nombre}`);
  const url = new URL(URL_BASE!);
  url.pathname = `/${nombre}`;
  await migrar(url.toString(), () => undefined);
  const pool = new Pool({ connectionString: url.toString(), max: 5 });
  // Al borrar la base con FORCE, PostgreSQL corta las conexiones que sigan abiertas
  // (57P01). Sin un manejador de "error", ese corte tumba la suite completa en CI
  // aunque todas las pruebas hayan pasado. Las consultas que fallen siguen fallando.
  let cerrando = false;
  const ignorarAlCerrar = (err: Error) => {
    if (!cerrando) throw err;
  };
  pool.on('error', ignorarAlCerrar);
  pool.on('connect', (cliente) => cliente.on('error', ignorarAlCerrar));
  return {
    pool,
    async cerrar() {
      cerrando = true;
      await pool.end();
      await admin.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
      await admin.end();
    },
  };
}

/** Correo falso que guarda lo enviado para revisarlo en la prueba. */
export function correoFalso() {
  const enviados: Correo[] = [];
  return {
    enviados,
    enviador: {
      async enviar(c: Correo) {
        enviados.push(c);
      },
    },
  };
}

/** App completa de CU-02 (empresas) sobre la base temporal, con correo falso en lugar de SMTP. */
export function appCu02(
  pool: Pool,
  correo = correoFalso(),
  deps: Dependencias = crearDependencias(),
) {
  return { app: crearApp(env, deps, { db: pool, correo: correo.enviador }), correo, deps };
}

/** RIF con formato válido y número aleatorio, para no chocar con el UNIQUE de `empresa.rif`. */
const rifAleatorio = () =>
  `J-${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}-${Math.floor(Math.random() * 10)}`;

/** Inserta una empresa de prueba y devuelve su id. */
export async function insertarEmpresa(
  pool: Pool,
  perfil: PerfilEmpresa = 'GRANDE',
  activa = true,
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO empresa (nombre, rif, perfil, activa) VALUES ($1, $2, $3, $4) RETURNING id`,
    [`Empresa ${randomUUID().slice(0, 6)}`, rifAleatorio(), perfil, activa],
  );
  return rows[0].id;
}

/** Inserta un empleado de prueba (salario integral 400) y devuelve su id. */
export async function insertarEmpleado(pool: Pool, empresaId: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO empleado (empresa_id, cedula, nombre, area, cargo, salario_integral, fecha_ingreso)
     VALUES ($1, $2, 'Ana Pérez', 'Ventas', 'Analista', 400, '2023-01-16') RETURNING id`,
    [empresaId, `V-${Math.floor(1e6 + Math.random() * 9e7)}`],
  );
  return rows[0].id;
}

/** Usuario insertado en la base de pruebas, con lo necesario para firmar su token. */
export interface UsuarioPrueba {
  id: string;
  email: string;
  rol: Rol;
  empresaId: string | null;
  empleadoId: string | null;
}

/** Inserta un usuario del rol dado; los EMPLEADO reciben un empleado propio y ADMIN_PLATAFORMA no tiene empresa. */
export async function insertarUsuario(
  pool: Pool,
  rol: Rol,
  empresaId: string | null,
  opciones: { activo?: boolean; empleadoId?: string } = {},
): Promise<UsuarioPrueba> {
  const empleadoId =
    rol === 'EMPLEADO' ? (opciones.empleadoId ?? (await insertarEmpleado(pool, empresaId!))) : null;
  const email = `${rol.toLowerCase()}.${randomUUID().slice(0, 8)}@prueba.demo`;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO usuario (empresa_id, empleado_id, email, hash_clave, rol, activo)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      rol === 'ADMIN_PLATAFORMA' ? null : empresaId,
      empleadoId,
      email,
      HASH,
      rol,
      opciones.activo ?? true,
    ],
  );
  return { id: rows[0].id, email, rol, empresaId, empleadoId };
}

/** Token de sesión válido para el usuario, firmado con el secreto de pruebas. */
export const tokenDe = (u: UsuarioPrueba) =>
  firmarToken(
    { id: u.id, rol: u.rol, empresaId: u.empresaId, empleadoId: u.empleadoId },
    env.JWT_SECRET,
    env.JWT_EXPIRA_MINUTOS,
  );

/** Acciones registradas en la auditoría por un usuario, en orden de creación. */
export async function auditoriaDe(pool: Pool, usuarioId: string) {
  const { rows } = await pool.query<{ accion: string; entidad: string; detalle: unknown }>(
    `SELECT accion, entidad, detalle FROM registro_auditoria WHERE usuario_id = $1 ORDER BY id`,
    [usuarioId],
  );
  return rows;
}

/** Extrae el token del enlace que llega por correo. */
export function tokenDelCorreo(c: Correo): string {
  const m = /token=([^\s]+)/.exec(c.cuerpo);
  if (!m) throw new Error('El correo no trae enlace');
  return decodeURIComponent(m[1]);
}
