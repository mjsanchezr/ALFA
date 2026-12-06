/**
 * Capa de dominio: reglas puras sobre los archivos de soporte (tipo real y nombre seguro).
 * Las usa ServicioGestionSolicitudes al adjuntar un soporte.
 */

/**
 * Tipos de archivo permitidos para los soportes (RF-SOL-03).
 * Se detectan por su contenido ("firma" de los primeros bytes), no por la extensión
 * ni por el tipo que declara el navegador, que el usuario puede cambiar.
 */
export type TipoMime = 'application/pdf' | 'image/jpeg' | 'image/png';

/** Primeros bytes ("números mágicos") que identifican cada formato permitido. */
const FIRMAS: { mime: TipoMime; bytes: number[] }[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

/** Devuelve el tipo real del archivo según su firma, o null si no es PDF, JPG ni PNG. */
export function detectarMime(contenido: Buffer): TipoMime | null {
  const firma = FIRMAS.find((f) => f.bytes.every((b, i) => contenido[i] === b));
  return firma?.mime ?? null;
}

/** Nombre seguro para guardar y para Content-Disposition: sin rutas ni caracteres de control. */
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
