// Cliente de la API del módulo Empresas: empresas cliente, tipos de anticipo, usuarios de la empresa,
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
// inicio y cierre de sesión, recuperar/restablecer la clave y consentimiento de datos.
// Lo usan las pantallas de este módulo, el Layout y useSesion.
import type { Empresa, Paginado, PerfilEmpresa, TipoDeAnticipo, Usuario } from '@alfa/shared';
import { api, CLAVE_USUARIO, EVENTO_SESION, sesion } from '../../shared/api/cliente';

/** Llamadas de CU-02 Empresas. Responsable: Marcel Garavito. */
/** Datos para registrar una empresa; se crea junto con su primer Administrador de RRHH. */
export interface EmpresaNueva {
  nombre: string;
  rif: string;
  perfil: PerfilEmpresa;
  adminRrhh: { email: string };
}

/** Configuración de un tipo de anticipo para una empresa: se activa o no, con tope y soportes opcionales. */
export type TipoConfig = Pick<TipoDeAnticipo, 'codigo' | 'activo'> &
  Partial<Pick<TipoDeAnticipo, 'topeMonto' | 'soportesRequeridos'>>;

/**
 * GET /empresas: lista paginada (20 por página) para el administrador de la plataforma.
 *
 * Secuencia: [EMR-02.02] recorrido «Listar las empresas cliente» (GET /api/empresas), paso 2 de 10.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-02.01 frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:129 (cargar)
 *   Después: EMR-02.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarEmpresas()» en AdministrarEmpresas.
 */
export const listarEmpresas = (pagina = 1) =>
  api<Paginado<Empresa>>(`/empresas?pagina=${pagina}&tamanoPagina=20`);

/**
 * GET /empresas/:id
 *
 * Secuencia: [EMR-03.02] recorrido «Ver la ficha de la empresa» (GET /api/empresas/:id), paso 2 de
 *   12.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-03.01 frontend/src/modules/empresas/paginas/MiEmpresa.tsx:31 (MiEmpresa)
 *   Después: EMR-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: obtenerEmpresa()» en MiEmpresa.
 */
export const obtenerEmpresa = (id: string) => api<Empresa>(`/empresas/${id}`);

/**
 * POST /empresas: alta de empresa cliente.
 *
 * Secuencia: [EMR-01.02] recorrido «Registrar la empresa» (POST /api/empresas), paso 2 de 16.
 *   Historia Registrar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-01.01 frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:160 (registrar)
 *   Después: EMR-01.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: registrarEmpresa()» en AdministrarEmpresas.
 */
export const registrarEmpresa = (datos: EmpresaNueva) =>
  api<Empresa>('/empresas', { method: 'POST', body: JSON.stringify(datos) });

/** DELETE /empresas/:id: baja lógica; la empresa queda inactiva y conserva su historial. */
// [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 2 CLIENTE API] Viene de `AdministrarEmpresas.tsx` (`desactivar`).
// Envía DELETE /api/empresas/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.delete('/:id', ...)`).
// Secuencia: [EMR-09.02] recorrido «Dar de baja la empresa» (DELETE /api/empresas/:id), paso 2 de
//   13.
//   Historia Eliminar empresa (Gestión de empresas, segundo Sprint).
//   Antes:   EMR-09.01 frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:202 (desactivar)
//   Después: EMR-09.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: desactivarEmpresa()» en AdministrarEmpresas.
export const desactivarEmpresa = (id: string) => api<void>(`/empresas/${id}`, { method: 'DELETE' });

/** Historia «Modificar empresa»: solo el administrador de la plataforma. */
// Campos opcionales: solo se envían los que cambian.
export interface CambiosEmpresa {
  nombre?: string;
  perfil?: PerfilEmpresa;
  moneda?: string;
}

/** PUT /empresas/:id */
// [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 2 CLIENTE API] Viene de `DetalleEmpresa.tsx` (`guardar`).
// Envía PUT /api/empresas/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.put('/:id', ...)`).
// Secuencia: [EMR-06.02] recorrido «Guardar los cambios de la empresa» (PUT /api/empresas/:id),
//   paso 2 de 13.
//   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
//   Antes:   EMR-06.01 frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:65 (guardar)
//   Después: EMR-06.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: modificarEmpresa()» en DetalleEmpresa.
export const modificarEmpresa = (id: string, cambios: CambiosEmpresa) =>
  api<Empresa>(`/empresas/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/**
 * GET /empresas/:id/tipos-anticipo: tipos de anticipo disponibles en la empresa.
 *
 * Secuencia: [EMR-04.02] recorrido «Listar los tipos de anticipo de la empresa» (GET
 *   /api/empresas/:id/tipos-anticipo), paso 2 de 13.
 *   Historia Consultar empresa (Gestión de empresas, primer Sprint).
 *   Antes:   EMR-04.01 frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51 (SaldoEmpleado)
 *   Antes:   EMR-04.01 frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32 (TiposDeAnticipo) y 3 más
 *   Después: EMR-04.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarTipos()» en AccionesBorrador,
 *   NuevaSolicitud, SaldoEmpleado, TiposDeAnticipo.
 */
export const listarTipos = (empresaId: string) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`);

/** PUT /empresas/:id/tipos-anticipo: reemplaza la configuración de los tipos (solo ADMIN_PLATAFORMA). */
// [HU 7 SPRINT 2: MODIFICAR EMPRESA (TIPOS) - PASO 2B CLIENTE API] Viene de `TiposDeAnticipo.tsx` (`guardar`).
// Envía PUT /api/empresas/:id/tipos-anticipo -> SALTA A: `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.put('/:id/tipos-anticipo', ...)`).
// Secuencia: [EMR-07.02] recorrido «Configurar los tipos de anticipo» (PUT
//   /api/empresas/:id/tipos-anticipo), paso 2 de 19.
//   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
//   Antes:   EMR-07.01 frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:81 (guardar)
//   Después: EMR-07.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: configurarTipos()» en TiposDeAnticipo.
export const configurarTipos = (empresaId: string, tipos: TipoConfig[]) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`, {
    method: 'PUT',
    body: JSON.stringify(tipos),
  });

/** Roles que pueden existir dentro de una empresa; ADMIN_PLATAFORMA no pertenece a ninguna. */
export type RolDeEmpresa = 'EMPLEADO' | 'ADMIN_RRHH' | 'TESORERIA' | 'FINANZAS';

/** Alta de un usuario de la empresa; empleadoId vincula la cuenta con un empleado (rol EMPLEADO). */
export interface UsuarioNuevo {
  email: string;
  rol: RolDeEmpresa;
  empleadoId?: string;
}

/**
 * GET /empresas/:id/usuarios: usuarios de la empresa (hasta 50 por página).
 *
 * Secuencia: [USU-01.02] recorrido «Listar los usuarios de la empresa» (GET
 *   /api/empresas/:id/usuarios), paso 2 de 14.
 *   Usuarios de la empresa (épica Gestión de empresas).
 *   Antes:   USU-01.01 frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:66 (cargar)
 *   Después: USU-01.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: listarUsuarios()» en UsuariosEmpresa.
 */
export const listarUsuarios = (empresaId: string, pagina = 1) =>
  api<Paginado<Usuario>>(`/empresas/${empresaId}/usuarios?pagina=${pagina}&tamanoPagina=50`);

/**
 * POST /empresas/:id/usuarios: el usuario recibe un correo para definir su clave.
 *
 * Secuencia: [USU-02.02] recorrido «Crear un usuario de la empresa» (POST
 *   /api/empresas/:id/usuarios), paso 2 de 23.
 *   Usuarios de la empresa (épica Gestión de empresas).
 *   Antes:   USU-02.01 frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:88 (crear)
 *   Después: USU-02.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: crearUsuario()» en UsuariosEmpresa.
 */
export const crearUsuario = (empresaId: string, datos: UsuarioNuevo) =>
  api<Usuario>(`/empresas/${empresaId}/usuarios`, { method: 'POST', body: JSON.stringify(datos) });

/**
 * PUT /empresas/:id/usuarios/:usuarioId: cambia el rol o activa/desactiva la cuenta.
 *
 * Secuencia: [USU-03.02] recorrido «Cambiar el rol o el estado de un usuario» (PUT
 *   /api/empresas/:id/usuarios/:usuarioId), paso 2 de 14.
 *   Usuarios de la empresa (épica Gestión de empresas).
 *   Antes:   USU-03.01 frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:118 (cambiar)
 *   Después: USU-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: modificarUsuario()» en UsuariosEmpresa.
 */
export const modificarUsuario = (
  empresaId: string,
  usuarioId: string,
  cambios: { rol?: RolDeEmpresa; activo?: boolean },
) =>
  api<Usuario>(`/empresas/${empresaId}/usuarios/${usuarioId}`, {
    method: 'PUT',
    body: JSON.stringify(cambios),
  });

// --- Autenticación, recuperación de clave y consentimiento ---

// Se reexporta para que useSesion y las pantallas lo tomen de este módulo.
export { EVENTO_SESION };

/** Autenticación (CU-02, RF-EMR-04). Responsable: Marcel Garavito. */
// expiraEn: duración del token según el servidor.
export interface RespuestaLogin {
  token: string;
  expiraEn: number;
  usuario: Usuario;
}

/**
 * Avisa a useSesion (y con él a RutaProtegida y el Layout) que la sesión cambió.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/api.ts:224 (iniciarSesion)
 *   Antes:   frontend/src/modules/empresas/api.ts:247 (cerrarSesion)
 */
function avisarCambio() {
  window.dispatchEvent(new Event(EVENTO_SESION));
}

/** Usuario de la sesión actual, o null si nadie ha iniciado sesión. */
// Sin token no hay sesión, aunque quede un usuario guardado de antes.
// Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
//   Antes:   frontend/src/modules/empresas/useSesion.ts:34 (leer)
export function usuarioEnSesion(): Usuario | null {
  if (!sesion.obtenerToken()) return null;
  try {
    const guardado = sessionStorage.getItem(CLAVE_USUARIO);
    return guardado ? (JSON.parse(guardado) as Usuario) : null;
  } catch {
    return null;
  }
}

/** POST /auth/login: guarda token y usuario en sessionStorage y avisa del cambio de sesión. */
// [FLUJO BÁSICO - LOGIN PASO 2 CLIENTE API] Viene desde `Ingresar.tsx` (`enviar`).
// 1. Envía POST /api/auth/login -> SALTA A: `backend/src/app.ts` -> `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.post('/login', ...)`).
// 2. Cuando la API responde `{ token, usuario }`, guarda el JWT en `sessionStorage`, dispara `EVENTO_SESION` y REGRESA el `usuario` a `Ingresar.tsx`.
// Secuencia: [ACC-01.02] recorrido «Iniciar sesión» (POST /api/auth/login), paso 2 de 10.
//   Acceso (inicio de sesión y clave, común a todas las historias).
//   Antes:   ACC-01.01 frontend/src/modules/empresas/paginas/Ingresar.tsx:64 (enviar)
//   Después: ACC-01.03 frontend/src/shared/api/cliente.ts:97 (api)
// Diagramas: árbol de React (18), figura como «→ api: iniciarSesion()» en Ingresar.
export async function iniciarSesion(email: string, clave: string): Promise<Usuario> {
  const r = await api<RespuestaLogin>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, clave }),
  });
  sesion.guardarToken(r.token);
  try {
    sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(r.usuario));
  } catch {
    /* almacenamiento no disponible */
  }
  avisarCambio();
  return r.usuario;
}

/**
 * Cierra la sesión solo en el navegador: borra token y usuario.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/shared/componentes/Layout.tsx:69 (salir)
 *   Después: frontend/src/modules/empresas/api.ts:197 (avisarCambio)
 * Diagramas: árbol de React (18), figura como «→ api: cerrarSesion()» en Layout.
 */
export function cerrarSesion(): void {
  sesion.cerrar();
  try {
    sessionStorage.removeItem(CLAVE_USUARIO);
  } catch {
    /* almacenamiento no disponible */
  }
  avisarCambio();
}

/**
 * POST /auth/recuperar-clave: envía el correo con el enlace; la API responde igual exista o no la cuenta.
 *
 * Secuencia: [ACC-04.02] recorrido «Pedir el enlace para recuperar la clave» (POST
 *   /api/auth/recuperar-clave), paso 2 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-04.01 frontend/src/modules/empresas/paginas/RecuperarClave.tsx:30 (enviar)
 *   Después: ACC-04.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: recuperarClave()» en RecuperarClave.
 */
export const recuperarClave = (email: string) =>
  api<void>('/auth/recuperar-clave', { method: 'POST', body: JSON.stringify({ email }) });

/**
 * POST /auth/restablecer-clave: define la clave nueva con el token recibido por correo.
 *
 * Secuencia: [ACC-05.02] recorrido «Cambiar la clave con el enlace» (POST
 *   /api/auth/restablecer-clave), paso 2 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-05.01 frontend/src/modules/empresas/paginas/RestablecerClave.tsx:39 (enviar)
 *   Después: ACC-05.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: restablecerClave()» en RestablecerClave.
 */
export const restablecerClave = (token: string, clave: string) =>
  api<void>('/auth/restablecer-clave', {
    method: 'POST',
    body: JSON.stringify({ token, clave }),
  });

/** Usuario de la sesión más si ya aceptó la política de datos. */
export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

/**
 * GET /auth/yo: se usa tras ingresar para decidir si falta el consentimiento.
 *
 * Secuencia: [ACC-02.02] recorrido «Leer los datos del usuario con sesión» (GET /api/auth/yo), paso
 *   2 de 10.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-02.01 frontend/src/modules/empresas/paginas/Ingresar.tsx:64 (enviar)
 *   Después: ACC-02.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: obtenerUsuarioActual()» en Ingresar.
 */
export const obtenerUsuarioActual = () => api<UsuarioActual>('/auth/yo');

/**
 * POST /auth/consentimiento: registra la aceptación de una versión de la política de datos.
 *
 * Secuencia: [ACC-03.02] recorrido «Aceptar la política de datos» (POST /api/auth/consentimiento),
 *   paso 2 de 8.
 *   Acceso (inicio de sesión y clave, común a todas las historias).
 *   Antes:   ACC-03.01 frontend/src/modules/empresas/paginas/Consentimiento.tsx:47 (aceptar)
 *   Después: ACC-03.03 frontend/src/shared/api/cliente.ts:97 (api)
 * Diagramas: árbol de React (18), figura como «→ api: aceptarConsentimiento()» en Consentimiento.
 */
export const aceptarConsentimiento = (versionPolitica: string) =>
  api<void>('/auth/consentimiento', {
    method: 'POST',
    body: JSON.stringify({ versionPolitica }),
  });
