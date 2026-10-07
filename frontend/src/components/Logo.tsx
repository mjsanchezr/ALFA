import { useId } from 'react';

/**
 * Marca de ALFA: una "A" cuyo travesaño es una flecha que sube (el adelanto que llega antes),
 * sobre un cuadrado índigo. El mismo dibujo está en public/favicon.svg.
 */
export function LogoMarca({ tamano = 40, className }: { tamano?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const fondo = `alfa-fondo-${id}`;
  const flecha = `alfa-flecha-${id}`;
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
        <linearGradient id={flecha} x1="18" y1="42" x2="50" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7AF0DC" />
          <stop offset="1" stopColor="#22C9B0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${fondo})`} />
      <path
        d="M15 51 29.3 15.9a2.9 2.9 0 0 1 5.4 0L49 51"
        fill="none"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 40.5 40.5 32.7"
        fill="none"
        stroke={`url(#${flecha})`}
        strokeWidth="5.6"
        strokeLinecap="round"
      />
      <path
        d="M38.2 28 47.5 29.9 42 37.7Z"
        fill={`url(#${flecha})`}
        stroke={`url(#${flecha})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Logo completo: la marca y el nombre, con el lema opcional. */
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
