import type { Usuario } from '@alfa/shared';
import { api, sesion } from './cliente';

/** Autenticación (CU-02, RF-EMR-04). Responsable: Marcel Garavito. */
export interface RespuestaLogin {
  token: string;
  expiraEn: number;
  usuario: Usuario;
}

const CLAVE_USUARIO = 'alfa.usuario';
/** Evento que avisa a la interfaz que la sesión cambió (ingreso o salida). */
export const EVENTO_SESION = 'alfa:sesion';

function avisarCambio() {
  window.dispatchEvent(new Event(EVENTO_SESION));
}

/** Usuario de la sesión actual, o null si nadie ha iniciado sesión. */
export function usuarioEnSesion(): Usuario | null {
  if (!sesion.obtenerToken()) return null;
  try {
    const guardado = sessionStorage.getItem(CLAVE_USUARIO);
    return guardado ? (JSON.parse(guardado) as Usuario) : null;
  } catch {
    return null;
  }
}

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

export function cerrarSesion(): void {
  sesion.cerrar();
  try {
    sessionStorage.removeItem(CLAVE_USUARIO);
  } catch {
    /* almacenamiento no disponible */
  }
  avisarCambio();
}

export const recuperarClave = (email: string) =>
  api<void>('/auth/recuperar-clave', { method: 'POST', body: JSON.stringify({ email }) });

export const restablecerClave = (token: string, clave: string) =>
  api<void>('/auth/restablecer-clave', {
    method: 'POST',
    body: JSON.stringify({ token, clave }),
  });

export type UsuarioActual = Usuario & { consentimientoAceptado: boolean };

export const obtenerUsuarioActual = () => api<UsuarioActual>('/auth/yo');

export const aceptarConsentimiento = (versionPolitica: string) =>
  api<void>('/auth/consentimiento', {
    method: 'POST',
    body: JSON.stringify({ versionPolitica }),
  });
