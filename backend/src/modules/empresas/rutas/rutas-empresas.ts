/**
 * Capa de rutas HTTP de CU-02: define los endpoints de autenticación, empresas, usuarios y
 * auditoría, valida la entrada con zod y aplica el control de acceso por rol. La lógica de
 * negocio está en los servicios; `app.ts` monta estos routers.
 */
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { CODIGOS_TIPO_ANTICIPO, PERFILES_EMPRESA, ROLES, TIPOS_SOPORTE } from '@alfa/shared';
import type { Env } from '../../../config/env';
import { noImplementado } from '../../../shared/http/errores';
import { esUuid, idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { requerirRol, verificarMismaEmpresa } from '../../../shared/middleware/autenticacion';
import {
  limitarSolicitudes,
  porCorreo,
  porIp,
} from '../../../shared/middleware/limite-solicitudes';
import { esquemaClave } from '../dominio/claves';
import type { ContextoEmpresas } from '../contexto';
import { ServicioAutenticacion } from '../servicios/servicio-autenticacion';
import { ServicioConsentimiento } from '../servicios/servicio-consentimiento';
import { ServicioGestionEmpresas } from '../servicios/servicio-gestion-empresas';
import { ServicioUsuarios } from '../servicios/servicio-usuarios';

// Respuesta 501 para los endpoints del contrato que se implementan en la Fase 2.
const pendiente = noImplementado('CU-02 Empresas');

// Los correos se guardan en minúsculas para que el inicio de sesión no dependa de mayúsculas.
const esquemaEmail = z.email('Correo inválido').max(254).toLowerCase();
/** Monto como texto con dos decimales (los montos nunca viajan como número flotante). */
const esquemaMonto = z
  .string()
  .regex(/^\d{1,12}\.\d{2}$/, 'Monto con dos decimales, p. ej. "150.00"');
/** Código de moneda ISO 4217 en mayúsculas. */
const esquemaMoneda = z.string().regex(/^[A-Z]{3}$/, 'Código de moneda de 3 letras (ISO 4217)');
/** Id de empresa de la URL, verificando que el usuario pertenezca a ella (RN-13). */
function empresaDeRuta(req: Request): string {
  const id = idDeRuta(req);
  verificarMismaEmpresa(req.usuario!, id);
  return id;
}

/** Datos para registrar una empresa cliente junto con su primer Administrador de RRHH. */
const esquemaEmpresaNueva = z.object({
  nombre: z.string().trim().min(1).max(200),
  // El RIF venezolano: letra de tipo, 8 dígitos y un dígito verificador.
  rif: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[JGVEP]-\d{8}-\d$/, 'RIF con formato J-12345678-9'),
  perfil: z.enum(PERFILES_EMPRESA),
  moneda: esquemaMoneda.default('VES'),
  adminRrhh: z.object({ email: esquemaEmail }),
});

/**
 * Cambios permitidos a una empresa: nombre, perfil y moneda. Todos opcionales (`partial`) y se
 * rechaza cualquier otro campo (`strict`), por ejemplo el RIF, que no se modifica.
 */
const esquemaEmpresaCambios = z
  .object({
    nombre: z.string().trim().min(1).max(200),
    perfil: z.enum(PERFILES_EMPRESA),
    moneda: esquemaMoneda,
  })
  .partial()
  .strict();

// ADMIN_PLATAFORMA no se asigna desde una empresa.
const esquemaRolDeEmpresa = z.enum(['EMPLEADO', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS']);

/** Datos para crear un usuario; un EMPLEADO debe indicar a qué empleado corresponde. */
const esquemaUsuarioNuevo = z.object({
  email: esquemaEmail,
  rol: esquemaRolDeEmpresa,
  empleadoId: z.string().refine(esUuid, 'Id de empleado inválido').optional(),
});

/** Cambios permitidos a un usuario: rol y estado activo. */
const esquemaUsuarioCambios = z
  .object({ rol: esquemaRolDeEmpresa, activo: z.boolean() })
  .partial()
  .strict();

/** Configuración de los tipos de anticipo de una empresa: un elemento por tipo, sin repetirse. */
const esquemaTiposConfig = z
  .array(
    z.object({
      codigo: z.enum(CODIGOS_TIPO_ANTICIPO),
      activo: z.boolean(),
      topeMonto: esquemaMonto.nullable().optional(),
      causalesPermitidas: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
      soportesRequeridos: z.array(z.enum(TIPOS_SOPORTE)).max(4).optional(),
    }),
  )
  .max(CODIGOS_TIPO_ANTICIPO.length);

/** Milisegundos de un minuto, para expresar las ventanas de los límites. */
const MINUTO = 60_000;

/**
 * Límites de intentos de las rutas públicas (fuerza bruta y envío masivo de correos).
 * Login y recuperación se cuentan por correo y por IP (5 veces más); restablecer, por IP.
 */
function crearLimitesAuth(env: Env) {
  // Sin LIMITE_AUTH, el límite está activo salvo en las pruebas.
  const activo = env.LIMITE_AUTH ?? env.NODE_ENV !== 'test';
  // Devuelve los middleware de límite: por correo e IP (IP con cupo 5 veces mayor) o solo por IP.
  const limites = (maximo: number, ventanaMs: number, conCorreo: boolean): RequestHandler[] => {
    if (!activo) return [];
    if (!conCorreo) return [limitarSolicitudes({ maximo, ventanaMs, clave: porIp })];
    return [
      limitarSolicitudes({ maximo, ventanaMs, clave: porCorreo }),
      limitarSolicitudes({ maximo: maximo * 5, ventanaMs, clave: porIp }),
    ];
  };
  return {
    limiteLogin: limites(env.LIMITE_LOGIN_MAX, 15 * MINUTO, true),
    limiteRecuperar: limites(env.LIMITE_RECUPERAR_MAX, 60 * MINUTO, true),
    limiteRestablecer: limites(env.LIMITE_RESTABLECER_MAX, 15 * MINUTO, false),
  };
}

/**
 * Rutas públicas de autenticación (RF-EMR-04, RF-EMR-05).
 * Se montan ANTES del middleware `autenticar`, salvo /yo y /consentimiento.
 */
export function crearRutasAuthPublicas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const auth = new ServicioAutenticacion(ctx);
  const { limiteLogin, limiteRecuperar, limiteRestablecer } = crearLimitesAuth(ctx.env);

  // Valida el formato de entrada; la verificación de credenciales ocurre en el servicio.
  // [FLUJO BÁSICO - LOGIN PASO 3 RUTA BACKEND] Viene de `iniciarSesion` (`frontend/src/modules/empresas/api.ts`).
  // Valida formato de email y clave con Zod -> SALTA A: `servicios/servicio-autenticacion.ts` -> `auth.iniciarSesion(email, clave)`.
  r.post('/login', ...limiteLogin, async (req, res) => {
    const { email, clave } = z
      .object({ email: esquemaEmail, clave: z.string().min(1).max(200) })
      .parse(req.body);
    res.json(await auth.iniciarSesion(email, clave));
  });

  // Siempre responde 202, exista o no el correo, para no revelar qué correos están registrados.
  r.post('/recuperar-clave', ...limiteRecuperar, async (req, res) => {
    const { email } = z.object({ email: esquemaEmail }).parse(req.body);
    await auth.recuperarClave(email);
    res.status(202).end();
  });

  // Cambia la clave con el token recibido por correo; 400 si el enlace no es válido o venció.
  r.post('/restablecer-clave', ...limiteRestablecer, async (req, res) => {
    const { token, clave } = z
      .object({ token: z.string().min(1).max(2000), clave: esquemaClave })
      .parse(req.body);
    await auth.restablecerClave(token, clave);
    res.status(204).end();
  });
  return r;
}

/** Rutas del usuario ya autenticado: quién soy (`/yo`) y aceptación de la política de datos (RF-EMR-05). */
export function crearRutasAuthPrivadas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const consentimiento = new ServicioConsentimiento(ctx);

  r.get('/yo', async (req, res) => {
    res.json(await consentimiento.yo(req.usuario!));
  });

  // Solo el empleado acepta la política de datos: es quien entrega sus datos personales.
  r.post('/consentimiento', requerirRol('EMPLEADO'), async (req, res) => {
    const { versionPolitica } = z
      .object({ versionPolitica: z.string().trim().min(1).max(20) })
      .parse(req.body);
    await consentimiento.aceptar(req.usuario!, versionPolitica);
    res.status(201).end();
  });
  return r;
}

/** CU-02 Gestión de empresas. Responsable: Marcel Garavito. */
export function crearRutasEmpresas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const empresas = new ServicioGestionEmpresas(ctx);
  const usuarios = new ServicioUsuarios(ctx);
  // Atajos de autorización: quién puede usar cada grupo de endpoints.
  const plataforma = requerirRol('ADMIN_PLATAFORMA');
  const rrhh = requerirRol('ADMIN_RRHH');
  const rrhhOPlataforma = requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA');

  // Lista de empresas cliente, con filtro opcional por estado; solo la plataforma ve todas.
  r.get('/', plataforma, async (req, res) => {
    const { activa } = z.object({ activa: z.enum(['true', 'false']).optional() }).parse(req.query);
    res.json(
      await empresas.listar(
        leerPaginacion(req.query),
        activa === undefined ? undefined : activa === 'true',
      ),
    );
  });

  // Registro de una empresa nueva con su configuración inicial.
  r.post('/', plataforma, async (req, res) => {
    const datos = esquemaEmpresaNueva.parse(req.body);
    res.status(201).json(await empresas.registrar(datos, req.usuario!));
  });

  // `empresaDeRuta` verifica que RRHH consulte solo su propia empresa (RN-13).
  r.get('/:id', rrhhOPlataforma, async (req, res) => {
    res.json(await empresas.obtener(empresaDeRuta(req)));
  });

  // Modificar una empresa es exclusivo de la plataforma.
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 3 RUTA BACKEND] Viene de `modificarEmpresa` (`empresas/api.ts`).
  // Exige rol `ADMIN_PLATAFORMA` y valida body con Zod (`esquemaEmpresaCambios`) -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.modificar(...)`.
  r.put('/:id', plataforma, async (req, res) => {
    const id = idDeRuta(req);
    const cambios = esquemaEmpresaCambios.parse(req.body);
    res.json(await empresas.modificar(id, cambios, req.usuario!));
  });

  // "Eliminar" desactiva la empresa (RN-14); no se borra nada.
  // [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 3 RUTA BACKEND] Viene de `desactivarEmpresa` (`empresas/api.ts`).
  // Exige rol `ADMIN_PLATAFORMA` y valida UUID -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.desactivar(...)`.
  r.delete('/:id', plataforma, async (req, res) => {
    await empresas.desactivar(idDeRuta(req), req.usuario!);
    res.status(204).end();
  });

  // Cualquier usuario de la empresa consulta los tipos (el empleado elige uno al solicitar).
  r.get('/:id/tipos-anticipo', async (req, res) => {
    res.json(await empresas.listarTipos(empresaDeRuta(req)));
  });

  // Brief v1.1 (restricción «Acceso por rol»): RRHH solo consulta su empresa; los tipos de
  // anticipo los configura el administrador de la plataforma desde «Empresas cliente».
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA (TIPOS) - PASO 3B RUTA BACKEND] Viene de `configurarTipos` (`empresas/api.ts`).
  // Exige `ADMIN_PLATAFORMA` -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.configurarTipos(...)`.
  r.put('/:id/tipos-anticipo', plataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const config = esquemaTiposConfig.parse(req.body);
    res.json(await empresas.configurarTipos(id, config, req.usuario!));
  });

  // Consulta de a quién se avisa en cada evento; la edición llegará en la Fase 2.
  r.get('/:id/reglas-notificacion', rrhh, async (req, res) => {
    res.json(await empresas.listarReglas(empresaDeRuta(req)));
  });
  r.put('/:id/reglas-notificacion', rrhh, pendiente); // Fase 2 (RF-EMR-07)

  // Lista paginada de usuarios de la empresa, con filtro opcional por rol.
  r.get('/:id/usuarios', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const { rol } = z.object({ rol: z.enum(ROLES).optional() }).parse(req.query);
    res.json(await usuarios.listar(id, leerPaginacion(req.query), rol));
  });

  r.post('/:id/usuarios', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const datos = esquemaUsuarioNuevo.parse(req.body);
    res.status(201).json(await usuarios.crear(id, datos, req.usuario!));
  });

  r.put('/:id/usuarios/:usuarioId', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const usuarioId = idDeRuta(req, 'usuarioId');
    const cambios = esquemaUsuarioCambios.parse(req.body);
    res.json(await usuarios.modificar(id, usuarioId, cambios, req.usuario!));
  });

  // Eliminar un usuario equivale a desactivarlo: conserva su historial.
  r.delete('/:id/usuarios/:usuarioId', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const usuarioId = idDeRuta(req, 'usuarioId');
    await usuarios.modificar(id, usuarioId, { activo: false }, req.usuario!);
    res.status(204).end();
  });
  return r;
}

/** Consulta de auditoría con filtros (RF-EMR-08, Fase 2). */
export function crearRutasAuditoria(_ctx: ContextoEmpresas): Router {
  const r = Router();
  r.get('/', requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA'), pendiente);
  return r;
}
