/**
 * Fábrica de la aplicación Express (capa de arranque HTTP). Aquí se configuran los
 * middleware de seguridad, se monta cada módulo bajo `/api` y se instalan los manejadores de
 * errores. La usan `server.ts` (producción) y las pruebas de integración (con infraestructura
 * falsa).
 *
 * Diagramas: componentes (33), Archivos propios de src/ (src); clases (21), cajas «control» app,
 *   Infraestructura.
 */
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
import { crearRutasComunicados, crearRutasNotificaciones } from './modules/notificaciones';

/** Ruta de la especificación OpenAPI del proyecto (el contrato de la API). */
export const RUTA_OPENAPI = path.resolve(__dirname, '../../docs/api/openapi.yaml');

/**
 * Lee y convierte a objeto el YAML de OpenAPI; devuelve null si el archivo no existe.
 *
 * Secuencia: [SIS-02.02] recorrido «Entregar el contrato de la API» (GET /api/openapi.json), paso 2
 *   de 2.
 *   Sistema (común a todas las historias).
 *   Antes:   SIS-02.01 backend/src/app.ts:155 (ruta GET /api/openapi.json)
 *   Después: la respuesta vuelve a SIS-02.01 backend/src/app.ts:155 (ruta GET /api/openapi.json)
 * Diagramas: clases (21), caja «control» app, fila «Controladores», columna «Común a todos los
 *   módulos»; componentes (33), Archivos propios de src/ (src).
 */
function cargarOpenApi(): object | null {
  // En Docker la especificación se copia junto al build; en local está en docs/api.
  const candidatos = [RUTA_OPENAPI, path.resolve(__dirname, '../../../docs/api/openapi.yaml')];
  const ruta = candidatos.find((c) => fs.existsSync(c));
  return ruta ? (YAML.parse(fs.readFileSync(ruta, 'utf8')) as object) : null;
}

/**
 * Infraestructura que las pruebas pueden reemplazar (base de datos temporal, correo falso).
 *
 * Diagramas: clases (21), caja Infraestructura, fila «Servicios», columna «Común a todos los
 *   módulos».
 */
export interface Infraestructura {
  db?: Pool;
  correo?: EnviadorCorreo;
  /** Dónde se guardan los soportes cifrados de CU-01 (S3, disco o memoria en pruebas). */
  almacen?: AlmacenSoportes;
}

/**
 * Construye la aplicación Express completa.
 * @param env configuración ya validada (ver `config/env.ts`).
 * @param deps servicios de cada módulo; por defecto los reales.
 * @param infra piezas de infraestructura que las pruebas reemplazan (BD, correo, soportes).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/server.ts:17 (app)
 *   Después: backend/src/dependencias.ts:47 (crearDependencias)
 *   Después: backend/src/shared/db/pool.ts:22 (obtenerPool)
 *   Después: backend/src/modules/empresas/servicios/correo.ts:39 (crearEnviadorSmtp) y 15 más
 * Diagramas: clases (21), caja «control» app, fila «Controladores», columna «Común a todos los
 *   módulos»; componentes (33), Archivos propios de src/ (src).
 */
export function crearApp(
  env: Env,
  deps: Dependencias = crearDependencias(),
  infra: Infraestructura = {},
): Express {
  // Los cuatro objetos siguientes son el "contexto" que reciben las rutas de cada módulo.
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
  // No revelar la tecnología del servidor en las cabeceras de respuesta.
  app.disable('x-powered-by');
  // Detrás de un proxy (nginx en docker-compose, Render): req.ip es la IP real del cliente,
  // necesaria para el límite de intentos de las rutas públicas de autenticación. El número de
  // saltos de confianza se ajusta con TRUST_PROXY (por defecto 1) sin tocar el código.
  app.set('trust proxy', env.TRUST_PROXY);
  // Cabeceras de seguridad HTTP y política CORS limitada al origen del frontend.
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGEN }));
  // Cuerpos JSON de hasta 1 MB; los soportes de CU-01 se suben por otra vía.
  app.use(express.json({ limit: '1mb' }));
  app.locals.deps = deps;

  // Todo cuelga de un router común montado en /api.
  const api = express.Router();

  // Comprobación de vida para el balanceador y Docker; no requiere autenticación.
  // Secuencia: [SIS-01.03] recorrido «Comprobar que la API responde» (GET /api/salud), paso 3 de 3.
  //   Sistema (común a todas las historias).
  //   Antes:   SIS-01.02 frontend/src/shared/api/cliente.ts:97 (api), por HTTP
  //   Después: la respuesta vuelve a SIS-01.01 frontend/src/shared/api/cliente.ts:144 (obtenerSalud)
  // Diagramas: clases (21), caja «control» app, fila «Controladores», columna «Común a todos los
  //   módulos»; componentes (33), Archivos propios de src/ (src).
  api.get('/salud', (_req, res) => {
    res.json({
      estado: 'ok',
      servicio: 'alfa-api',
      version: process.env.npm_package_version ?? '0.1.0',
    });
  });

  const openapi = cargarOpenApi();
  if (openapi) {
    /**
     * Devuelve la especificación OpenAPI de la API en formato JSON. Solo se registra si se encontró
     * el archivo de la especificación.
     *
     * Secuencia: [SIS-02.01] recorrido «Entregar el contrato de la API» (GET /api/openapi.json),
     *   paso 1 de 2.
     *   Sistema (común a todas las historias).
     *   Después: SIS-02.02 backend/src/app.ts:55 (cargarOpenApi)
     * Diagramas: clases (21), caja «control» app, fila «Controladores», columna «Común a todos los
     *   módulos»; componentes (33), Archivos propios de src/ (src).
     */
    api.get('/openapi.json', (_req, res) => {
      res.json(openapi);
    });
    api.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  }

  // Rutas públicas
  // [FLUJO BÁSICO - ENTRADA BACKEND LOGIN] POST /api/auth/login SALTA A: `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`crearRutasAuthPublicas`)
  // Login y recuperación de clave: son las únicas rutas que no exigen token.
  api.use('/auth', crearRutasAuthPublicas(cu02));

  // A partir de aquí todo requiere JWT (RNF-01). Cada petición comprueba además que el
  // usuario y su empresa sigan activos; las pruebas unitarias, sin base de datos, solo la firma.
  // Con base de datos real se consulta en cada petición si el usuario sigue activo (revocación).
  const verificarActivo =
    infra.db || env.NODE_ENV !== 'test'
      ? (id: string) => usuarioHabilitado(cu02.db, id)
      : undefined;
  // [FLUJO BÁSICO - MIDDLEWARE GLOBAL DE TODAS LAS HISTORIAS]
  // Toda petición autenticada pasa primero por `autenticar` (`backend/src/shared/middleware/autenticacion.ts`)
  // y `usuarioHabilitado` (`backend/src/modules/empresas/servicios/servicio-autenticacion.ts`), que llenan `req.usuario`
  // con `{ id, rol, empresaId, empleadoId }`. Luego salta al router de cada épica:
  // Desde aquí, cualquier ruta sin un JWT válido responde 401. Cada módulo luego exige su rol.
  api.use(autenticar(env.JWT_SECRET, verificarActivo));
  api.use('/auth', crearRutasAuthPrivadas(cu02));
  // CU-02 Empresas (HU 7 Modificar empresa, HU 8 Eliminar empresa) -> SALTA A: `modules/empresas/rutas/rutas-empresas.ts`
  api.use('/empresas', crearRutasEmpresas(cu02));
  api.use('/auditoria', crearRutasAuditoria(cu02));
  // CU-03 Empleados (HU 5 Modificar empleado, HU 6 Eliminar empleado) -> SALTA A: `modules/empleados/rutas/rutas-empleados.ts`
  api.use('/empleados', crearRutasEmpleados({ db: cu02.db, deps }));
  // CU-01 Solicitudes (HU 1 Pagar solicitud, HU 2 Consultar solicitudes) -> SALTA A: `modules/solicitudes/rutas/rutas-solicitudes.ts`
  api.use('/solicitudes', crearRutasSolicitudes(cu01));
  api.use('/notificaciones', crearRutasNotificaciones({ db: cu02.db, deps }));
  // CU-04 Notificaciones RRHH (HU 3 Modificar notificación, HU 4 Eliminar notificación) -> SALTA A: `modules/notificaciones/rutas/rutas-comunicados.ts`
  // Épica Gestión de notificaciones (Brief v1.1): notificaciones de RRHH para todo el personal.
  api.use('/comunicados', crearRutasComunicados({ db: cu02.db, deps, correo: cu02.correo }));

  app.use('/api', api);

  // Despliegue en un solo servicio (Render): la API sirve también la aplicación web compilada.
  // Modo "un solo servicio": la API también entrega la web compilada (SPA).
  if (env.WEB_DIR) {
    const web = path.resolve(env.WEB_DIR);
    app.use(express.static(web, { index: false, maxAge: '1h' }));
    // Rutas de la web (/solicitudes/…, /empleados…): todo lo que no es /api devuelve index.html.
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(path.join(web, 'index.html'));
    });
  }

  // Siempre al final: primero el 404 para rutas desconocidas y luego el manejador central de errores.
  app.use(rutaNoEncontrada);
  app.use(manejadorDeErrores);
  return app;
}
