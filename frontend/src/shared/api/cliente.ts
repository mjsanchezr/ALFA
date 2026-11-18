// Cliente HTTP único de la API y manejo de la sesión (token en sessionStorage). Lo usan todos los módulos.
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

// La sesión vive en sessionStorage: se borra al cerrar la pestaña y no se comparte entre pestañas.
// Las claves llevan el prefijo "alfa." para no chocar con otras aplicaciones del mismo origen.
const CLAVE_TOKEN = 'alfa.token';
export const CLAVE_USUARIO = 'alfa.usuario';
/** Evento que avisa a la interfaz que la sesión cambió (ingreso o salida). */
export const EVENTO_SESION = 'alfa:sesion';

/** Lectura, guardado y borrado del token JWT. Si sessionStorage no está disponible (modo privado, por ejemplo) no falla. */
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

/** Borra token y usuario y avisa a la interfaz (EVENTO_SESION) para que useSesion se actualice y RutaProtegida redirija. */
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
  // Authorization solo se envía si hay token; el servidor responde 401 si venció.
  // Se arma una copia de los encabezados para no modificar los del llamador.
  const encabezados = new Headers(opciones.headers);
  const token = sesion.obtenerToken();
  if (token) encabezados.set('Authorization', `Bearer ${token}`);
  // Con FormData (subida de archivos) el navegador pone solo el Content-Type con su separador; no se debe fijar.
  if (opciones.body && !(opciones.body instanceof FormData)) {
    encabezados.set('Content-Type', 'application/json');
  }

  const respuesta = await fetch(`/api${ruta}`, { ...opciones, headers: encabezados });
  // 204 = sin contenido: no hay JSON que leer.
  if (respuesta.status === 204) return undefined as T;

  // Token vencido o revocado: se cierra la sesión y RutaProtegida lleva a /ingresar.
  // En /auth/login un 401 son credenciales incorrectas, no una sesión vencida.
  if (respuesta.status === 401 && token && ruta !== '/auth/login') sesionVencida();

  // Si el cuerpo no es JSON válido se usa null y se devuelve un error genérico.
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

/** Respuesta del endpoint de salud (GET /api/salud). */
export interface EstadoServicio {
  estado: string;
  servicio: string;
  version?: string;
}

/** Consulta si la API está viva; no requiere sesión. */
export const obtenerSalud = () => api<EstadoServicio>('/salud');
