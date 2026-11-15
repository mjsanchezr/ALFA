import type { ErrorApi } from '@alfa/shared';

/** Error devuelto por la API con el formato común { codigo, mensaje }. */
export class ErrorDeApi extends Error {
  constructor(
    public readonly estado: number,
    public readonly codigo: string,
    mensaje: string,
    /** Detalle del error: por ejemplo, los campos inválidos de un 400 VALIDACION. */
    public readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeApi';
  }
}

const CLAVE_TOKEN = 'alfa.token';
export const CLAVE_USUARIO = 'alfa.usuario';
/** Evento que avisa a la interfaz que la sesión cambió (ingreso o salida). */
export const EVENTO_SESION = 'alfa:sesion';

export const sesion = {
  obtenerToken: (): string | null => {
    try {
      return sessionStorage.getItem(CLAVE_TOKEN);
    } catch {
      return null;
    }
  },
  guardarToken: (token: string) => {
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
    } catch {
      /* almacenamiento no disponible */
    }
  },
  cerrar: () => {
    try {
      sessionStorage.removeItem(CLAVE_TOKEN);
    } catch {
      /* almacenamiento no disponible */
    }
  },
};

function sesionVencida() {
  sesion.cerrar();
  try {
    sessionStorage.removeItem(CLAVE_USUARIO);
  } catch {
    /* almacenamiento no disponible */
  }
  window.dispatchEvent(new Event(EVENTO_SESION));
}

/**
 * Cliente HTTP de la API. Todas las rutas son relativas a /api; en desarrollo,
 * Vite las redirige al backend o al mock (ver vite.config.ts).
 */
export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const encabezados = new Headers(opciones.headers);
  const token = sesion.obtenerToken();
  if (token) encabezados.set('Authorization', `Bearer ${token}`);
  if (opciones.body && !(opciones.body instanceof FormData)) {
    encabezados.set('Content-Type', 'application/json');
  }

  const respuesta = await fetch(`/api${ruta}`, { ...opciones, headers: encabezados });
  if (respuesta.status === 204) return undefined as T;

  // Token vencido o revocado: se cierra la sesión y RutaProtegida lleva a /ingresar.
  // En /auth/login un 401 son credenciales incorrectas, no una sesión vencida.
  if (respuesta.status === 401 && token && ruta !== '/auth/login') sesionVencida();

  const cuerpo: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const error = (cuerpo ?? {}) as Partial<ErrorApi>;
    throw new ErrorDeApi(
      respuesta.status,
      error.codigo ?? 'ERROR_DESCONOCIDO',
      error.mensaje ?? `Error ${respuesta.status}`,
      error.detalles,
    );
  }
  return cuerpo as T;
}

export interface EstadoServicio {
  estado: string;
  servicio: string;
  version?: string;
}

export const obtenerSalud = () => api<EstadoServicio>('/salud');
