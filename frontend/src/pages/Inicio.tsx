import { Link } from 'react-router';
import { EstadoApi } from '../components/EstadoApi';
import { MODULOS } from '../modulos';

export function Inicio() {
  return (
    <>
      <section className="portada">
        <h1>Tus anticipos de ley, sin correos, sin papeles perdidos y sin esperar semanas.</h1>
        <p>
          ALFA digitaliza la solicitud, validación y aprobación del anticipo de prestaciones
          sociales (Art. 144 LOTTT) y avisa a cada área cuando le toca actuar.
        </p>
        <EstadoApi />
      </section>

      <section aria-labelledby="titulo-modulos">
        <h2 id="titulo-modulos">Módulos</h2>
        <ul className="tarjetas">
          {MODULOS.map((m) => (
            <li key={m.codigo} className="tarjeta">
              <span className="etiqueta">{m.codigo}</span>
              <h3>
                <Link to={m.ruta}>{m.titulo}</Link>
              </h3>
              <p>{m.descripcion}</p>
              <p className="responsable">Responsable: {m.responsable}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
