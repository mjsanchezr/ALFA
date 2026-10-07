import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Notificacion } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import {
  listarNotificaciones,
  marcarNotificacionLeida,
  type BandejaNotificaciones,
} from '../../api/notificaciones';
import { useSesion } from '../empresas/useSesion';
import '../empresas/empresas.css';
import '../solicitudes/solicitudes.css';
import './notificaciones.css';

function fecha(iso: string): string {
  return new Date(iso).toLocaleString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** CU-04 RF-NOT-05: bandeja de avisos del usuario autenticado, con leídas y no leídas. */
export function Notificaciones() {
  const usuario = useSesion();
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<BandejaNotificaciones | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    let activo = true;
    listarNotificaciones({ pagina })
      .then((d) => {
        if (activo) {
          setDatos(d);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (activo) setError(err instanceof ErrorDeApi ? err.message : 'No se pudo cargar');
      });
    return () => {
      activo = false;
    };
  }, [pagina]);

  useEffect(() => {
    if (usuario && usuario.rol !== 'ADMIN_PLATAFORMA') return cargar();
  }, [usuario, cargar]);

  async function marcar(n: Notificacion) {
    if (n.leida) return;
    try {
      await marcarNotificacionLeida(n.id);
      setDatos((prev) =>
        prev
          ? {
              ...prev,
              noLeidas: Math.max(0, prev.noLeidas - 1),
              datos: prev.datos.map((x) => (x.id === n.id ? { ...x, leida: true } : x)),
            }
          : prev,
      );
    } catch (err: unknown) {
      setError(err instanceof ErrorDeApi ? err.message : 'No se pudo marcar como leída');
    }
  }

  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Bandeja de avisos</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para ver tus avisos.
        </p>
      </section>
    );
  }
  if (usuario.rol === 'ADMIN_PLATAFORMA') {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Bandeja de avisos</h1>
        <p>Los avisos son datos de cada empresa: esta sección no aplica a tu rol.</p>
      </section>
    );
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamanoPagina)) : 1;

  return (
    <section className="modulo">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-04</span>
          <h1>Bandeja de avisos</h1>
        </div>
        {datos && datos.noLeidas > 0 && (
          <span className="contador-no-leidas" aria-label={`${datos.noLeidas} sin leer`}>
            {datos.noLeidas} sin leer
          </span>
        )}
      </div>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      {datos && datos.datos.length === 0 && <p>No tienes avisos por ahora.</p>}

      {datos && datos.datos.length > 0 && (
        <ul className="lista-avisos">
          {datos.datos.map((n) => (
            <li key={n.id} className={n.leida ? 'aviso' : 'aviso aviso-no-leida'}>
              <div className="aviso-cabecera">
                <h2 className="aviso-titulo">{n.titulo}</h2>
                {!n.leida && (
                  <span className="aviso-punto" aria-label="Sin leer" title="Sin leer" />
                )}
              </div>
              <p className="aviso-mensaje">{n.mensaje}</p>
              <div className="aviso-pie">
                <time dateTime={n.fechaCreacion}>{fecha(n.fechaCreacion)}</time>
                {n.solicitudId && <Link to={`/solicitudes/${n.solicitudId}`}>Ver solicitud</Link>}
                {!n.leida && (
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => marcar(n)}
                  >
                    Marcar como leída
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPaginas > 1 && (
        <nav className="paginacion" aria-label="Páginas">
          <button
            type="button"
            className="boton boton-secundario"
            disabled={pagina <= 1}
            onClick={() => setPagina(pagina - 1)}
          >
            Anterior
          </button>
          <span>
            Página {pagina} de {totalPaginas}
          </span>
          <button
            type="button"
            className="boton boton-secundario"
            disabled={pagina >= totalPaginas}
            onClick={() => setPagina(pagina + 1)}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  );
}
