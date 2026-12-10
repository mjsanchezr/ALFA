/**
 * Capa de rutas HTTP de CU-02: define los endpoints de autenticación, empresas, usuarios y
 * auditoría, valida la entrada con zod y aplica el control de acceso por rol. La lógica de
 * negocio está en los servicios; `app.ts` monta estos routers.
 *
 * Diagramas: componentes (33), empresas/rutas (src > modules > empresas); clases (21), caja
 *   «control» RouterEmpresas.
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
/**
 * Id de empresa de la URL, verificando que el usuario pertenezca a ella (RN-13).
 *
 * Secuencia: paso común de 8 recorridos. Por ejemplo, [EMR-03.07] «Ver la ficha de la empresa» (GET
 *   /api/empresas/:id), paso 7 de 12.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 *   Después: EMR-03.08 backend/src/shared/http/ids.ts:48 (idDeRuta)
 *   Es el paso [EMR-03.07] [EMR-04.06] [EMR-05.04] [EMR-07.07] [USU-01.07] [USU-02.07] [USU-03.07]
 *     [USU-04.04]. Para seguir otro recorrido, busca su código con el número siguiente.
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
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
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:164 (crearRutasAuthPublicas)
 *   Después: backend/src/modules/empresas/rutas/rutas-empresas.ts:139 (limites)
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
function crearLimitesAuth(env: Env) {
  // Sin LIMITE_AUTH, el límite está activo salvo en las pruebas.
  const activo = env.LIMITE_AUTH ?? env.NODE_ENV !== 'test';
  // Devuelve los middleware de límite: por correo e IP (IP con cupo 5 veces mayor) o solo por IP.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   backend/src/modules/empresas/rutas/rutas-empresas.ts:128 (crearLimitesAuth)
  //   Después: backend/src/shared/middleware/limite-solicitudes.ts:95 (porIp)
  //   Después: backend/src/shared/middleware/limite-solicitudes.ts:45 (limitarSolicitudes)
  //   Después: backend/src/shared/middleware/limite-solicitudes.ts:105 (porCorreo)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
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
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/modules/empresas/rutas/rutas-empresas.ts:128 (crearLimitesAuth)
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
export function crearRutasAuthPublicas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const auth = new ServicioAutenticacion(ctx);
  const { limiteLogin, limiteRecuperar, limiteRestablecer } = crearLimitesAuth(ctx.env);

  // Valida el formato de entrada; la verificación de credenciales ocurre en el servicio.
  // [FLUJO BÁSICO - LOGIN PASO 3 RUTA BACKEND] Viene de `iniciarSesion` (`frontend/src/modules/empresas/api.ts`).
  // Valida formato de email y clave con Zod -> SALTA A: `servicios/servicio-autenticacion.ts` -> `auth.iniciarSesion(email, clave)`.
  // Secuencia: [ACC-01.04] recorrido «Iniciar sesión» (POST /api/auth/login), paso 4 de 10.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   ACC-01.03 frontend/src/shared/api/cliente.ts:97 (api), por HTTP
  //   Después: ACC-01.05 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:113 (iniciarSesion)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.post('/login', ...limiteLogin, async (req, res) => {
    const { email, clave } = z
      .object({ email: esquemaEmail, clave: z.string().min(1).max(200) })
      .parse(req.body);
    res.json(await auth.iniciarSesion(email, clave));
  });

  // Siempre responde 202, exista o no el correo, para no revelar qué correos están registrados.
  // Secuencia: [ACC-04.04] recorrido «Pedir el enlace para recuperar la clave» (POST
  //   /api/auth/recuperar-clave), paso 4 de 10.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   ACC-04.03 frontend/src/shared/api/cliente.ts:97 (api), por HTTP
  //   Después: ACC-04.05 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:169 (recuperarClave)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.post('/recuperar-clave', ...limiteRecuperar, async (req, res) => {
    const { email } = z.object({ email: esquemaEmail }).parse(req.body);
    await auth.recuperarClave(email);
    res.status(202).end();
  });

  // Cambia la clave con el token recibido por correo; 400 si el enlace no es válido o venció.
  // Secuencia: [ACC-05.04] recorrido «Cambiar la clave con el enlace» (POST
  //   /api/auth/restablecer-clave), paso 4 de 10.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   ACC-05.03 frontend/src/shared/api/cliente.ts:97 (api), por HTTP
  //   Después: ACC-05.05 backend/src/modules/empresas/servicios/servicio-autenticacion.ts:249 (restablecerClave)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.post('/restablecer-clave', ...limiteRestablecer, async (req, res) => {
    const { token, clave } = z
      .object({ token: z.string().min(1).max(2000), clave: esquemaClave })
      .parse(req.body);
    await auth.restablecerClave(token, clave);
    res.status(204).end();
  });
  return r;
}

/**
 * Rutas del usuario ya autenticado: quién soy (`/yo`) y aceptación de la política de datos (RF-EMR-05).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
export function crearRutasAuthPrivadas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const consentimiento = new ServicioConsentimiento(ctx);

  /**
   * Devuelve los datos del usuario autenticado y si ya aceptó la política de datos; responde 401 si
   * su cuenta ya no está activa.
   *
   * Secuencia: [ACC-02.05] recorrido «Leer los datos del usuario con sesión» (GET /api/auth/yo),
   *   paso 5 de 10.
   *   Acceso (inicio de sesión y clave, común a todas las historias).
   *   Antes:   ACC-02.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: ACC-02.06 backend/src/modules/empresas/servicios/servicio-consentimiento.ts:58 (yo)
   * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
   *   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
   */
  r.get('/yo', async (req, res) => {
    res.json(await consentimiento.yo(req.usuario!));
  });

  // Solo el empleado acepta la política de datos: es quien entrega sus datos personales.
  // Secuencia: [ACC-03.05] recorrido «Aceptar la política de datos» (POST
  //   /api/auth/consentimiento), paso 5 de 8.
  //   Acceso (inicio de sesión y clave, común a todas las historias).
  //   Antes:   ACC-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: ACC-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.post('/consentimiento', requerirRol('EMPLEADO'), async (req, res) => {
    const { versionPolitica } = z
      .object({ versionPolitica: z.string().trim().min(1).max(20) })
      .parse(req.body);
    await consentimiento.aceptar(req.usuario!, versionPolitica);
    res.status(201).end();
  });
  return r;
}

/**
 * CU-02 Gestión de empresas. Responsable: Marcel Garavito.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
export function crearRutasEmpresas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const empresas = new ServicioGestionEmpresas(ctx);
  const usuarios = new ServicioUsuarios(ctx);
  // Atajos de autorización: quién puede usar cada grupo de endpoints.
  const plataforma = requerirRol('ADMIN_PLATAFORMA');
  const rrhh = requerirRol('ADMIN_RRHH');
  const rrhhOPlataforma = requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA');

  // Lista de empresas cliente, con filtro opcional por estado; solo la plataforma ve todas.
  // Secuencia: [EMR-02.05] recorrido «Listar las empresas cliente» (GET /api/empresas), paso 5 de
  //   10.
  //   Historia Consultar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   EMR-02.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-02.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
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
  // Secuencia: [EMR-01.05] recorrido «Registrar la empresa» (POST /api/empresas), paso 5 de 16.
  //   Historia Registrar empresa (Gestión de empresas, primer Sprint). Diagrama de secuencia 11,
  //     mensaje 8.
  //   Antes:   EMR-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.post('/', plataforma, async (req, res) => {
    const datos = esquemaEmpresaNueva.parse(req.body);
    res.status(201).json(await empresas.registrar(datos, req.usuario!));
  });

  // `empresaDeRuta` verifica que RRHH consulte solo su propia empresa (RN-13).
  // Secuencia: [EMR-03.05] recorrido «Ver la ficha de la empresa» (GET /api/empresas/:id), paso 5
  //   de 12.
  //   Historia Consultar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   EMR-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.get('/:id', rrhhOPlataforma, async (req, res) => {
    res.json(await empresas.obtener(empresaDeRuta(req)));
  });

  // Modificar una empresa es exclusivo de la plataforma.
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 3 RUTA BACKEND] Viene de `modificarEmpresa` (`empresas/api.ts`).
  // Exige rol `ADMIN_PLATAFORMA` y valida body con Zod (`esquemaEmpresaCambios`) -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.modificar(...)`.
  // Secuencia: [EMR-06.05] recorrido «Guardar los cambios de la empresa» (PUT /api/empresas/:id),
  //   paso 5 de 13.
  //   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   EMR-06.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-06.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.put('/:id', plataforma, async (req, res) => {
    const id = idDeRuta(req);
    const cambios = esquemaEmpresaCambios.parse(req.body);
    res.json(await empresas.modificar(id, cambios, req.usuario!));
  });

  // "Eliminar" desactiva la empresa (RN-14); no se borra nada.
  // [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 3 RUTA BACKEND] Viene de `desactivarEmpresa` (`empresas/api.ts`).
  // Exige rol `ADMIN_PLATAFORMA` y valida UUID -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.desactivar(...)`.
  // Secuencia: [EMR-09.05] recorrido «Dar de baja la empresa» (DELETE /api/empresas/:id), paso 5 de
  //   13.
  //   Historia Eliminar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   EMR-09.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-09.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.delete('/:id', plataforma, async (req, res) => {
    await empresas.desactivar(idDeRuta(req), req.usuario!);
    res.status(204).end();
  });

  // Cualquier usuario de la empresa consulta los tipos (el empleado elige uno al solicitar).
  // Secuencia: [EMR-04.05] recorrido «Listar los tipos de anticipo de la empresa» (GET
  //   /api/empresas/:id/tipos-anticipo), paso 5 de 13.
  //   Historia Consultar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   EMR-04.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-04.06 backend/src/modules/empresas/rutas/rutas-empresas.ts:53 (empresaDeRuta)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.get('/:id/tipos-anticipo', async (req, res) => {
    res.json(await empresas.listarTipos(empresaDeRuta(req)));
  });

  // Brief v1.1 (restricción «Acceso por rol»): RRHH solo consulta su empresa; los tipos de
  // anticipo los configura el administrador de la plataforma desde «Empresas cliente».
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA (TIPOS) - PASO 3B RUTA BACKEND] Viene de `configurarTipos` (`empresas/api.ts`).
  // Exige `ADMIN_PLATAFORMA` -> SALTA A: `servicios/servicio-gestion-empresas.ts` -> `empresas.configurarTipos(...)`.
  // Secuencia: [EMR-07.05] recorrido «Configurar los tipos de anticipo» (PUT
  //   /api/empresas/:id/tipos-anticipo), paso 5 de 19.
  //   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   EMR-07.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-07.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.put('/:id/tipos-anticipo', plataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const config = esquemaTiposConfig.parse(req.body);
    res.json(await empresas.configurarTipos(id, config, req.usuario!));
  });

  // Consulta de a quién se avisa en cada evento; la edición llegará en la Fase 2.
  // Secuencia: [EMR-05.02] recorrido «Consultar a quién se avisa en cada evento» (GET
  //   /api/empresas/:id/reglas-notificacion), paso 2 de 11.
  //   Historia Consultar empresa (Gestión de empresas, primer Sprint).
  //   Antes:   EMR-05.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: EMR-05.03 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.get('/:id/reglas-notificacion', rrhh, async (req, res) => {
    res.json(await empresas.listarReglas(empresaDeRuta(req)));
  });
  /**
   * Edición por RRHH de las reglas de notificación de su empresa: todavía no está construida (Fase
   * 2) y responde 501.
   *
   * Secuencia: [EMR-08.02] recorrido «Cambiar las reglas de aviso (sin implementar, responde 501)»
   *   (PUT /api/empresas/:id/reglas-notificacion), paso 2 de 3.
   *   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
   *   Antes:   EMR-08.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: EMR-08.03 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
   *   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
   */
  r.put('/:id/reglas-notificacion', rrhh, pendiente); // Fase 2 (RF-EMR-07)

  // Lista paginada de usuarios de la empresa, con filtro opcional por rol.
  // Secuencia: [USU-01.05] recorrido «Listar los usuarios de la empresa» (GET
  //   /api/empresas/:id/usuarios), paso 5 de 14.
  //   Usuarios de la empresa (épica Gestión de empresas).
  //   Antes:   USU-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: USU-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.get('/:id/usuarios', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const { rol } = z.object({ rol: z.enum(ROLES).optional() }).parse(req.query);
    res.json(await usuarios.listar(id, leerPaginacion(req.query), rol));
  });

  /**
   * RRHH (solo en su empresa) o el administrador de la plataforma crean un usuario de la empresa;
   * responde 201 con la cuenta creada.
   *
   * Secuencia: [USU-02.05] recorrido «Crear un usuario de la empresa» (POST
   *   /api/empresas/:id/usuarios), paso 5 de 23.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-02.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: USU-02.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
   *   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
   */
  r.post('/:id/usuarios', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const datos = esquemaUsuarioNuevo.parse(req.body);
    res.status(201).json(await usuarios.crear(id, datos, req.usuario!));
  });

  /**
   * RRHH (solo en su empresa) o el administrador de la plataforma cambian el rol o el estado de un
   * usuario de la empresa.
   *
   * Secuencia: [USU-03.05] recorrido «Cambiar el rol o el estado de un usuario» (PUT
   *   /api/empresas/:id/usuarios/:usuarioId), paso 5 de 14.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: USU-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
   *   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
   */
  r.put('/:id/usuarios/:usuarioId', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const usuarioId = idDeRuta(req, 'usuarioId');
    const cambios = esquemaUsuarioCambios.parse(req.body);
    res.json(await usuarios.modificar(id, usuarioId, cambios, req.usuario!));
  });

  // Eliminar un usuario equivale a desactivarlo: conserva su historial.
  // Secuencia: [USU-04.02] recorrido «Desactivar a un usuario» (DELETE
  //   /api/empresas/:id/usuarios/:usuarioId), paso 2 de 11.
  //   Usuarios de la empresa (épica Gestión de empresas).
  //   Antes:   USU-04.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: USU-04.03 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
  //   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
  r.delete('/:id/usuarios/:usuarioId', rrhhOPlataforma, async (req, res) => {
    const id = empresaDeRuta(req);
    const usuarioId = idDeRuta(req, 'usuarioId');
    await usuarios.modificar(id, usuarioId, { activo: false }, req.usuario!);
    res.status(204).end();
  });
  return r;
}

/**
 * Consulta de auditoría con filtros (RF-EMR-08, Fase 2).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas y
 *   seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
 */
export function crearRutasAuditoria(_ctx: ContextoEmpresas): Router {
  const r = Router();
  /**
   * Consulta de la auditoría para RRHH y el administrador de la plataforma: todavía no está
   * construida (Fase 2) y responde 501.
   *
   * Secuencia: [USU-05.02] recorrido «Consultar el registro de auditoría (sin implementar, responde
   *   501)» (GET /api/auditoria), paso 2 de 3.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   USU-05.01 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
   *   Después: USU-05.03 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
   * Diagramas: clases (21), caja «control» RouterEmpresas, fila «Controladores», columna «Empresas
   *   y seguridad (CU-02)»; componentes (33), empresas/rutas (src > modules > empresas).
   */
  r.get('/', requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA'), pendiente);
  return r;
}
