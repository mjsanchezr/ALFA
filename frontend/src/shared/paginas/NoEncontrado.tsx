// Pantalla 404: se muestra para cualquier ruta que no exista (ver el comodín "*" en App.tsx).
// Diagramas: árbol de React (18), nodo NoEncontrado.
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

/**
 * Aviso de página inexistente con un enlace para volver al inicio (que redirige según el rol).
 *
 * Pantalla: «Página no encontrada». En producción: (cualquier otra dirección) (declarada en
 *   frontend/src/App.tsx:115).
 * Diagramas: árbol de React (18), App > LayoutAcceso > NoEncontrado («pantalla · *»).
 */
export function NoEncontrado() {
  return (
    <section className="modulo tarjeta-acceso">
      <p className="codigo-error">404</p>
      <h1>Página no encontrada</h1>
      <p className="subtitulo">La dirección no existe o cambió de lugar.</p>
      <Link to="/" className="boton boton-secundario">
        <ArrowLeft size={18} aria-hidden="true" /> Volver al inicio
      </Link>
    </section>
  );
}
