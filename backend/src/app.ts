import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Env } from './config/env';
import { crearDependencias, type Dependencias } from './dependencias';
import { manejadorDeErrores, rutaNoEncontrada } from './shared/http/errores';
import { autenticar } from './shared/middleware/autenticacion';
import {
  crearRutasAuditoria,
  crearRutasAuthPrivadas,
  crearRutasAuthPublicas,
  crearRutasEmpresas,
} from './modules/empresas';
import { crearRutasEmpleados } from './modules/empleados';
import { crearRutasSolicitudes } from './modules/solicitudes';
import { crearRutasNotificaciones, crearRutasReportes } from './modules/notificaciones';

export const RUTA_OPENAPI = path.resolve(__dirname, '../../docs/api/openapi.yaml');

function cargarOpenApi(): object | null {
  // En Docker la especificación se copia junto al build; en local está en docs/api.
  const candidatos = [RUTA_OPENAPI, path.resolve(__dirname, '../../../docs/api/openapi.yaml')];
  const ruta = candidatos.find((c) => fs.existsSync(c));
  return ruta ? (YAML.parse(fs.readFileSync(ruta, 'utf8')) as object) : null;
}

export function crearApp(env: Env, deps: Dependencias = crearDependencias()): Express {
  const app = express();
  app.disable('x-powered-by');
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
  api.use('/auth', crearRutasAuthPublicas());

  // A partir de aquí todo requiere JWT (RNF-01)
  api.use(autenticar(env.JWT_SECRET));
  api.use('/auth', crearRutasAuthPrivadas());
  api.use('/empresas', crearRutasEmpresas());
  api.use('/auditoria', crearRutasAuditoria());
  api.use('/empleados', crearRutasEmpleados());
  api.use('/solicitudes', crearRutasSolicitudes());
  api.use('/notificaciones', crearRutasNotificaciones());
  api.use('/reportes', crearRutasReportes());

  app.use('/api', api);
  app.use(rutaNoEncontrada);
  app.use(manejadorDeErrores);
  return app;
}
