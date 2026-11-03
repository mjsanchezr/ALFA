import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Env } from './config/env';
import { crearDependencias, type Dependencias } from './dependencias';
import { obtenerPool } from './shared/db/pool';
import { manejadorDeErrores, rutaNoEncontrada } from './shared/http/errores';
import { autenticar } from './shared/middleware/autenticacion';
import {
  crearRutasAuditoria,
  crearRutasAuthPrivadas,
  crearRutasAuthPublicas,
  crearRutasEmpresas,
  crearEnviadorSmtp,
  usuarioHabilitado,
  type EnviadorCorreo,
} from './modules/empresas';
import { crearRutasEmpleados } from './modules/empleados';
import {
  Cifrador,
  crearAlmacen,
  crearRutasSolicitudes,
  type AlmacenSoportes,
} from './modules/solicitudes';
import {
  crearRutasComunicados,
  crearRutasNotificaciones,
  crearRutasReportes,
} from './modules/notificaciones';

export const RUTA_OPENAPI = path.resolve(__dirname, '../../docs/api/openapi.yaml');

function cargarOpenApi(): object | null {
  // En Docker la especificación se copia junto al build; en local está en docs/api.
  const candidatos = [RUTA_OPENAPI, path.resolve(__dirname, '../../../docs/api/openapi.yaml')];
  const ruta = candidatos.find((c) => fs.existsSync(c));
  return ruta ? (YAML.parse(fs.readFileSync(ruta, 'utf8')) as object) : null;
}

/** Infraestructura que las pruebas pueden reemplazar (base de datos temporal, correo falso). */
export interface Infraestructura {
  db?: Pool;
  correo?: EnviadorCorreo;
  /** Dónde se guardan los soportes cifrados de CU-01 (S3, disco o memoria en pruebas). */
  almacen?: AlmacenSoportes;
}

export function crearApp(
  env: Env,
  deps: Dependencias = crearDependencias(),
  infra: Infraestructura = {},
): Express {
  const app = express();
  // CU-02: el pool no se conecta hasta la primera consulta.
  const cu02 = {
    env,
    deps,
    db: infra.db ?? obtenerPool(env.DATABASE_URL),
    correo: infra.correo ?? crearEnviadorSmtp(env),
  };
  // CU-01: soportes cifrados en reposo (RNF-03).
  const cu01 = {
    env,
    deps,
    db: cu02.db,
    almacen: infra.almacen ?? crearAlmacen(env, cu02.db),
    cifrador: Cifrador.desdeEntorno(env.SOPORTES_CLAVE, env.JWT_SECRET),
  };
  app.disable('x-powered-by');
  // Detrás de un proxy (nginx en docker-compose, Render): req.ip es la IP real del cliente,
  // necesaria para el límite de intentos de las rutas públicas de autenticación. El número de
  // saltos de confianza se ajusta con TRUST_PROXY (por defecto 1) sin tocar el código.
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGEN }));
  app.use(express.json({ limit: '1mb' }));
  app.locals.deps = deps;

  const api = express.Router();

  api.get('/salud', (_req, res) => {
    res.json({
      estado: 'ok',
      servicio: 'alfa-api',
      version: process.env.npm_package_version ?? '0.1.0',
    });
  });

  const openapi = cargarOpenApi();
  if (openapi) {
    api.get('/openapi.json', (_req, res) => {
      res.json(openapi);
    });
    api.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  }

  // Rutas públicas
  api.use('/auth', crearRutasAuthPublicas(cu02));

  // A partir de aquí todo requiere JWT (RNF-01). Cada petición comprueba además que el
  // usuario y su empresa sigan activos; las pruebas unitarias, sin base de datos, solo la firma.
  const verificarActivo =
    infra.db || env.NODE_ENV !== 'test'
      ? (id: string) => usuarioHabilitado(cu02.db, id)
      : undefined;
  api.use(autenticar(env.JWT_SECRET, verificarActivo));
  api.use('/auth', crearRutasAuthPrivadas(cu02));
  api.use('/empresas', crearRutasEmpresas(cu02));
  api.use('/auditoria', crearRutasAuditoria(cu02));
  api.use('/empleados', crearRutasEmpleados({ db: cu02.db, deps }));
  api.use('/solicitudes', crearRutasSolicitudes(cu01));
  api.use('/notificaciones', crearRutasNotificaciones({ db: cu02.db, deps }));
  api.use('/reportes', crearRutasReportes(deps));
  // Épica Gestión de notificaciones (Brief v1.1): notificaciones de RRHH para todo el personal.
  api.use('/comunicados', crearRutasComunicados({ db: cu02.db, deps, correo: cu02.correo }));

  app.use('/api', api);

  // Despliegue en un solo servicio (Render): la API sirve también la aplicación web compilada.
  if (env.WEB_DIR) {
    const web = path.resolve(env.WEB_DIR);
    app.use(express.static(web, { index: false, maxAge: '1h' }));
    // Rutas de la web (/solicitudes/…, /empleados…): todo lo que no es /api devuelve index.html.
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(path.join(web, 'index.html'));
    });
  }

  app.use(rutaNoEncontrada);
  app.use(manejadorDeErrores);
  return app;
}
