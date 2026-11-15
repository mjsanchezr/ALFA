/**
 * Marca de ALFA: la letra griega alfa (α) en un solo trazo, con una moneda que sube a su
 * derecha: el anticipo que llega antes. Colores planos, sin degradados, para que se lea bien
 * desde 16 px (el favicon) hasta el tamaño de la pantalla de acceso.
 * El mismo dibujo está en public/favicon.svg.
 */
export function LogoMarca({ tamano = 40, className }: { tamano?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={tamano}
      height={tamano}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" rx="15" fill="var(--logo-fondo, #0a7d5d)" />
      <path
        d="M41.5 22c-2.6 9.4-5.6 21.5-14.2 21.5-6 0-9.8-4.6-9.8-10.6 0-6.4 4.4-11.4 10.4-11.4 7.7 0 10.6 8.6 12.8 15.2 1.5 4.4 3 6.8 6.6 6.8"
        fill="none"
        stroke="#fff"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="49.5" cy="16.5" r="4.6" fill="var(--logo-acento, #f4b740)" />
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
