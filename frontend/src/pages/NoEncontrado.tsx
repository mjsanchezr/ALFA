import { Link } from 'react-router';

export function NoEncontrado() {
  return (
    <section className="modulo">
      <h1>Página no encontrada</h1>
      <p>
        <Link to="/">Volver al inicio</Link>
      </p>
    </section>
  );
}
