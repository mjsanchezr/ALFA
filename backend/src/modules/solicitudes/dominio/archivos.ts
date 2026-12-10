/**
 * Capa de dominio: reglas puras sobre los archivos de soporte (tipo real y nombre seguro).
 * Las usa ServicioGestionSolicitudes al adjuntar un soporte.
 *
 * Diagramas: componentes (33), solicitudes/dominio (src > modules > solicitudes); clases (21),
 *   cajas «enumeration» TipoMime, «utility» archivos.
 */

/**
 * Tipos de archivo permitidos para los soportes (RF-SOL-03).
 * Se detectan por su contenido ("firma" de los primeros bytes), no por la extensión
 * ni por el tipo que declara el navegador, que el usuario puede cambiar.
 *
 * Diagramas: clases (21), caja «enumeration» TipoMime, fila «Alias de tipo», columna «Solicitudes
 *   (CU-01)».
 */
export type TipoMime = 'application/pdf' | 'image/jpeg' | 'image/png';

/** Primeros bytes ("números mágicos") que identifican cada formato permitido. */
const FIRMAS: { mime: TipoMime; bytes: number[] }[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

/**
 * Devuelve el tipo real del archivo según su firma, o null si no es PDF, JPG ni PNG.
 *
 * Secuencia: [SOL-03.12] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   12 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
 *     mensaje 10.
 *   Antes:   SOL-03.11 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:803 (adjuntarSoporte)
 *   Después: SOL-03.13 backend/src/shared/db/transaccion.ts:29 (enTransaccion)
 * Diagramas: clases (21), caja «utility» archivos, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function detectarMime(contenido: Buffer): TipoMime | null {
  const firma = FIRMAS.find((f) => f.bytes.every((b, i) => contenido[i] === b));
  return firma?.mime ?? null;
}

/**
 * Nombre seguro para guardar y para Content-Disposition: sin rutas ni caracteres de control.
 *
 * Secuencia: [SOL-03.16] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   16 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.15 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
 *   Después: SOL-03.17 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1616 (guardarSoporte)
 * Diagramas: clases (21), caja «utility» archivos, fila «Funciones de apoyo», columna «Solicitudes
 *   (CU-01)»; componentes (33), solicitudes/dominio (src > modules > solicitudes).
 */
export function nombreSeguro(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  const limpio = [...base.normalize('NFC')]
    .filter((c) => {
      const code = c.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f && c !== '"';
    })
    .join('')
    .trim()
    .slice(-150);
  return limpio || 'soporte';
}
