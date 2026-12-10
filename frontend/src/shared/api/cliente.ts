// Cliente HTTP único de la API y manejo de la sesión (token en sessionStorage). Lo usan todos los módulos.
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
import type { ErrorApi } from '@alfa/shared';

/** Error devuelto por la API con el formato común { codigo, mensaje }. */
export class ErrorDeApi extends Error {
  /**
   * Crea el error con el estado HTTP, el código y el mensaje que devolvió la API, y los detalles si
   * los hay (por ejemplo, los campos inválidos).
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/shared/api/cliente.ts:97 (api)
   *   Antes:   frontend/src/modules/solicitudes/api.ts:150 (descargarSoporte)
   *   Antes:   frontend/src/modules/solicitudes/api.ts:266 (descargar)
   */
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
/**
 * Nombre con el que se guarda en sessionStorage el usuario que inició sesión.
 */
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

/**
 * Borra token y usuario y avisa a la interfaz (EVENTO_SESION) para que useSesion se actualice y RutaProtegida redirija.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/shared/api/cliente.ts:97 (api)
 */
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
 *
 * Secuencia: paso común de 41 recorridos. Por ejemplo, [SOL-01.03] «Guardar el borrador» (POST
 *   /api/solicitudes), paso 3 de 31.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-01.02 frontend/src/modules/solicitudes/api.ts:87 (crearSolicitud)
 *   Después: SOL-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar), por HTTP
 *   Es el paso [SOL-01.03] [SOL-02.03] [SOL-03.03] [SOL-04.03] [SOL-05.03] [SOL-06.03] [SOL-07.03]
 *     [SOL-09.03] [SOL-11.03] [SOL-12.03] [SOL-13.03] [NOT-01.03] [NOT-02.03] [NOT-03.03]
 *     [NOT-04.03] [NOT-05.03] [NOT-06.03] [NOT-07.03] [NOT-08.03] [EMP-01.03] [EMP-03.03]
 *     [EMP-04.03] [EMP-05.03] [EMP-06.03] [EMP-07.03] [EMR-01.03] [EMR-02.03] [EMR-03.03]
 *     [EMR-04.03] [EMR-06.03] [EMR-07.03] [EMR-09.03] [USU-01.03] [USU-02.03] [USU-03.03]
 *     [ACC-01.03] [ACC-02.03] [ACC-03.03] [ACC-04.03] [ACC-05.03] [SIS-01.02]. Para seguir otro
 *     recorrido, busca su código con el número siguiente.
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

/**
 * Consulta si la API está viva; no requiere sesión.
 *
 * Secuencia: [SIS-01.01] recorrido «Comprobar que la API responde» (GET /api/salud), paso 1 de 3.
 *   Sistema (común a todas las historias).
 *   Después: SIS-01.02 frontend/src/shared/api/cliente.ts:97 (api)
 */
export const obtenerSalud = () => api<EstadoServicio>('/salud');
