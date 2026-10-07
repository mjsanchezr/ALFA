import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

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
