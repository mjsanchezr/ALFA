import type { Modulo } from '../modulos';

/** Pantalla provisional de cada módulo hasta que su responsable la implemente. */
export function ModuloPendiente({ modulo }: { modulo: Modulo }) {
  return (
    <section className="modulo">
      <span className="etiqueta">{modulo.codigo}</span>
      <h1>{modulo.titulo}</h1>
      <p>{modulo.descripcion}</p>
      <dl className="ficha">
        <dt>Responsable</dt>
        <dd>{modulo.responsable}</dd>
        <dt>Requerimientos del MVP</dt>
        <dd>{modulo.requerimientos.join(', ')}</dd>
      </dl>
      <p className="aviso">
        En construcción. Mientras tanto, desarrolla contra el mock: <code>npm run mock</code> y{' '}
        <code>npm run dev:mock -w frontend</code>.
      </p>
    </section>
  );
}
