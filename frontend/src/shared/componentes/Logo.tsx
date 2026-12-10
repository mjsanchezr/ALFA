// Logo de ALFA en SVG. Lo usan LayoutAcceso, el Layout principal y las pantallas de acceso.
// Diagramas: árbol de React (18), nodos LogoMarca, Logo.
import { useId } from 'react';

/**
 * Marca de ALFA: la letra griega alfa (α) en un solo trazo, con una moneda que sube a su
 * derecha (el anticipo que llega antes), sobre el cuadrado índigo de la paleta de ALFA.
 * El mismo dibujo está en public/favicon.svg.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/shared/componentes/Logo.tsx:60 (Logo)
 * Diagramas: árbol de React (18), App > LayoutAcceso > Logo > LogoMarca («componente»).
 */
export function LogoMarca({ tamano = 40, className }: { tamano?: number; className?: string }) {
  // useId da un identificador único por instancia: así los degradados del SVG no se pisan si el logo aparece varias veces.
  // Se quitan los ":" porque no son válidos dentro de url(#...).
  const id = useId().replace(/:/g, '');
  const fondo = `alfa-fondo-${id}`;
  const moneda = `alfa-moneda-${id}`;
  return (
    <svg
      viewBox="0 0 64 64"
      width={tamano}
      height={tamano}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={fondo} x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5470FF" />
          <stop offset="0.5" stopColor="#3347D6" />
          <stop offset="1" stopColor="#16247A" />
        </linearGradient>
        <linearGradient id={moneda} x1="45" y1="12" x2="54" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7AF0DC" />
          <stop offset="1" stopColor="#22C9B0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${fondo})`} />
      <path
        d="M41.5 22c-2.6 9.4-5.6 21.5-14.2 21.5-6 0-9.8-4.6-9.8-10.6 0-6.4 4.4-11.4 10.4-11.4 7.7 0 10.6 8.6 12.8 15.2 1.5 4.4 3 6.8 6.6 6.8"
        fill="none"
        stroke="#fff"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="49.5" cy="16.5" r="4.6" fill={`url(#${moneda})`} />
    </svg>
  );
}

/** Logo completo: la marca y el nombre, con el lema opcional. */
// claro: variante para fondos oscuros (cambia el color del texto por CSS).
// Secuencia: lo dibuja
//   Antes:   frontend/src/shared/componentes/Layout.tsx:40 (Layout)
//   Antes:   frontend/src/shared/componentes/LayoutAcceso.tsx:11 (LayoutAcceso)
// Diagramas: árbol de React (18), App > LayoutAcceso > Logo («componente»).
export function Logo({
  tamano = 36,
  lema = false,
  claro = false,
}: {
  tamano?: number;
  lema?: boolean;
  claro?: boolean;
}) {
  return (
    <span className={`logo${claro ? ' logo-claro' : ''}`}>
      <LogoMarca tamano={tamano} />
      <span className="logo-texto">
        <span className="logo-nombre">ALFA</span>
        {lema && <span className="logo-lema">Anticipos laborales</span>}
      </span>
    </span>
  );
}
