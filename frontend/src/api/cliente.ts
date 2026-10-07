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
