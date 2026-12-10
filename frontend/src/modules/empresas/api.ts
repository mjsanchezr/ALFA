// Cliente de la API del módulo Empresas: empresas cliente, tipos de anticipo, usuarios de la empresa,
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

/** GET /empresas: lista paginada (20 por página) para el administrador de la plataforma. */
export const listarEmpresas = (pagina = 1) =>
  api<Paginado<Empresa>>(`/empresas?pagina=${pagina}&tamanoPagina=20`);

/** GET /empresas/:id */
export const obtenerEmpresa = (id: string) => api<Empresa>(`/empresas/${id}`);

/** POST /empresas: alta de empresa cliente. */
export const registrarEmpresa = (datos: EmpresaNueva) =>
  api<Empresa>('/empresas', { method: 'POST', body: JSON.stringify(datos) });

/** DELETE /empresas/:id: baja lógica; la empresa queda inactiva y conserva su historial. */
// [HU 8 SPRINT 2: ELIMINAR EMPRESA - PASO 2 CLIENTE API] Viene de `AdministrarEmpresas.tsx` (`desactivar`).
// Envía DELETE /api/empresas/:id con JWT -> SALTA A: `backend/src/app.ts` (`autenticar`)
// -> `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.delete('/:id', ...)`).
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
export const modificarEmpresa = (id: string, cambios: CambiosEmpresa) =>
  api<Empresa>(`/empresas/${id}`, { method: 'PUT', body: JSON.stringify(cambios) });

/** GET /empresas/:id/tipos-anticipo: tipos de anticipo disponibles en la empresa. */
export const listarTipos = (empresaId: string) =>
  api<TipoDeAnticipo[]>(`/empresas/${empresaId}/tipos-anticipo`);

/** PUT /empresas/:id/tipos-anticipo: reemplaza la configuración de los tipos (solo ADMIN_PLATAFORMA). */
// [HU 7 SPRINT 2: MODIFICAR EMPRESA (TIPOS) - PASO 2B CLIENTE API] Viene de `TiposDeAnticipo.tsx` (`guardar`).
// Envía PUT /api/empresas/:id/tipos-anticipo -> SALTA A: `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.put('/:id/tipos-anticipo', ...)`).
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

/** GET /empresas/:id/usuarios: usuarios de la empresa (hasta 50 por página). */
export const listarUsuarios = (empresaId: string, pagina = 1) =>
  api<Paginado<Usuario>>(`/empresas/${empresaId}/usuarios?pagina=${pagina}&tamanoPagina=50`);

/** POST /empresas/:id/usuarios: el usuario recibe un correo para definir su clave. */
export const crearUsuario = (empresaId: string, datos: UsuarioNuevo) =>
  api<Usuario>(`/empresas/${empresaId}/usuarios`, { method: 'POST', body: JSON.stringify(datos) });

/** PUT /empresas/:id/usuarios/:usuarioId: cambia el rol o activa/desactiva la cuenta. */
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

/** Avisa a useSesion (y con él a RutaProtegida y el Layout) que la sesión cambió. */
function avisarCambio() {
  window.dispatchEvent(new Event(EVENTO_SESION));
}

/** Usuario de la sesión actual, o null si nadie ha iniciado sesión. */
// Sin token no hay sesión, aunque quede un usuario guardado de antes.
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

/** Cierra la sesión solo en el navegador: borra token y usuario. */
export function cerrarSesion(): void {
  sesion.cerrar();
  try {
    sessionStorage.removeItem(CLAVE_USUARIO);
  } catch {
    /* almacenamiento no disponible */
  }
  avisarCambio();
}

/** POST /auth/recuperar-clave: envía el correo con el enlace; la API responde igual exista o no la cuenta. */
export const recuperarClave = (email: string) =>
  api<void>('/auth/recuperar-clave', { method: 'POST', body: JSON.stringify({ email }) });

/** POST /auth/restablecer-clave: define la clave nueva con el token recibido por correo. */
export const restablecerClave = (token: string, clave: string) =>
  api<void>('/auth/restablecer-clave', {
    method: 'POST',
    body: JSON.stringify({ token, clave }),
  });

/** Usuario de la sesión más si ya aceptó la política de datos. */
export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

/** GET /auth/yo: se usa tras ingresar para decidir si falta el consentimiento. */
export const obtenerUsuarioActual = () => api<UsuarioActual>('/auth/yo');

/** POST /auth/consentimiento: registra la aceptación de una versión de la política de datos. */
export const aceptarConsentimiento = (versionPolitica: string) =>
  api<void>('/auth/consentimiento', {
    method: 'POST',
    body: JSON.stringify({ versionPolitica }),
  });
