import { useEffect, useState } from 'react';
import type { ComunicadoRecibido } from '@alfa/shared';
import { listarComunicadosRecibidos, marcarComunicadoLeido } from '../api-comunicados';
import { useLatido } from '../../../shared/hooks/useLatido';
import { formatoFechaHora } from '../formatoFechaHora';

/** Solo se aceptan respuestas con la forma de una notificación de RRHH. */
const esComunicado = (c: unknown): c is ComunicadoRecibido =>
  typeof c === 'object' &&
  c !== null &&
  typeof (c as ComunicadoRecibido).id === 'string' &&
  typeof (c as ComunicadoRecibido).leido === 'boolean';

/**
 * Historia «Consultar notificación» para el personal: las notificaciones que RRHH envió a toda
 * la empresa, separadas de los avisos de las solicitudes. Si no hay, no ocupa espacio.
 */
export function ComunicadosRecibidos() {
  const [comunicados, setComunicados] = useState<ComunicadoRecibido[]>([]);
  const [recarga, setRecarga] = useState(0);
  const latido = useLatido();

  useEffect(() => {
    let vigente = true;
    listarComunicadosRecibidos()
      .then((p) => {
        if (vigente) setComunicados(Array.isArray(p?.datos) ? p.datos.filter(esComunicado) : []);
      })
      .catch(() => {
        // Si no se pueden cargar, la bandeja de avisos sigue funcionando igual.
      });
    return () => {
      vigente = false;
    };
  }, [recarga, latido]);

  async function marcarLeido(id: string) {
    setComunicados((lista) => lista.map((c) => (c.id === id ? { ...c, leido: true } : c)));
    try {
      await marcarComunicadoLeido(id);
    } finally {
      setRecarga((n) => n + 1);
    }
  }

  if (comunicados.length === 0) return null;
  const sinLeer = comunicados.filter((c) => !c.leido).length;

  return (
    <section className="comunicados bloque" aria-labelledby="titulo-comunicados">
      <div className="aviso-cabecera">
        <h2 id="titulo-comunicados">Notificaciones de RRHH</h2>
        {sinLeer > 0 && <span className="estado">{sinLeer} sin leer</span>}
      </div>
      <ul className="avisos" aria-label="Notificaciones de RRHH">
        {comunicados.map((c) => (
          <li key={c.id} className={`aviso${c.leido ? '' : ' aviso-sin-leer'}`}>
            <h3 className="aviso-titulo">{c.titulo}</h3>
            <p className="aviso-mensaje">{c.mensaje}</p>
            <p className="aviso-pie">
              <time dateTime={c.fechaCreacion}>{formatoFechaHora(c.fechaCreacion)}</time>
              {c.fechaEdicion && <span>(editada)</span>}
              {!c.leido && (
                <button
                  type="button"
                  className="boton boton-secundario"
                  onClick={() => void marcarLeido(c.id)}
                >
                  Marcar como leída
                </button>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
