// Ruta /notificaciones: bandeja de avisos del usuario (cambios de estado de sus solicitudes) y, arriba, los comunicados de RRHH.
// Diagramas: árbol de React (18), nodo Notificaciones.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { listarNotificaciones, marcarNotificacionLeida, type PaginaDeAvisos } from '../api';
import { useSesion } from '../../empresas/useSesion';
import '../../empresas/empresas.css';
import '../../solicitudes/solicitudes.css';
import '../notificaciones.css';
import { useLatido } from '../../../shared/hooks/useLatido';
import { ComunicadosRecibidos } from './ComunicadosRecibidos';

// Cuántos avisos se piden por página a la API.
const TAMANO_PAGINA = 10;

// Filtros de la bandeja: todos los avisos o solo los no leídos.
const PESTANAS = [
  { etiqueta: 'Todos', soloSinLeer: false },
  { etiqueta: 'Sin leer', soloSinLeer: true },
];

/**
 * Texto para mostrar al usuario: el mensaje de la API o el indicado si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones)
 *   Antes:   frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:136 (marcarLeida)
 */
const mensajeDe = (err: unknown, porDefecto: string) =>
  err instanceof ErrorDeApi ? err.message : porDefecto;

/**
 * "2 oct 2026, 10:30" en la hora de Venezuela.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones)
 */
function formatoFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-VE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Caracas',
  });
}

/** Resultado de la última consulta; `clave` dice a qué filtro y página corresponde. */
interface Respuesta {
  clave: string;
  datos?: PaginaDeAvisos;
  error?: string;
}

/**
 * Bandeja de avisos del usuario (CU-04, RF-NOT-05).
 *
 * Pantalla: «Mis avisos». En producción: /notificaciones (declarada en frontend/src/App.tsx:108).
 *   Menú: «Avisos» (Empleado, RRHH, Tesorería, Finanzas).
 *   Historias que se ven aquí: Consultar notificación.
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [NOT-05.01] «Listar los avisos de las solicitudes», GET /api/notificaciones
 *     Después: NOT-05.02 frontend/src/modules/notificaciones/api.ts:30 (listarNotificaciones)
 *   marcarLeida(), línea 136: NOT-06.01 «Marcar el aviso como leído», PATCH /api/notificaciones/:id/leida
 *   [INICIO HU] Aquí empieza la historia Consultar notificación (HU 4 del primer Sprint, Gestión de
 *     notificaciones). Sus tramos: NOT-02 Listar las notificaciones enviadas; NOT-03 Listar las
 *     notificaciones recibidas; NOT-04 Marcar la notificación como leída; NOT-05 Listar los avisos
 *     de las solicitudes; NOT-06 Marcar el aviso como leído.
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Notificaciones («pantalla ·
 *   /notificaciones»).
 */
export function Notificaciones() {
  const usuario = useSesion();
  // Los avisos son por empresa: ADMIN_PLATAFORMA no pertenece a ninguna, así que no los tiene.
  const aplica = !!usuario && usuario.rol !== 'ADMIN_PLATAFORMA';
  // pestana: índice del filtro activo; pagina: página mostrada; recarga: cambia al marcar un aviso para volver a consultar.
  const [pestana, setPestana] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0);
  // Última respuesta de la API junto con la clave (filtro|página|recarga) a la que pertenece.
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  // Id del aviso que se está marcando como leído (deshabilita su botón mientras tanto).
  const [marcando, setMarcando] = useState<string | null>(null);
  const [errorAlMarcar, setErrorAlMarcar] = useState<string | null>(null);

  const soloSinLeer = PESTANAS[pestana].soloSinLeer;
  // Con la clave se sabe si la respuesta guardada corresponde al filtro y página actuales.
  const clave = `${soloSinLeer ? 'sin-leer' : 'todos'}|${pagina}|${recarga}`;
  // Los avisos nuevos llegan solos; el latido no cambia la clave, así que no parpadea.
  const latido = useLatido();

  // Pide los avisos cuando cambian la pestaña, la página o el latido. "activo" descarta respuestas de consultas ya reemplazadas.
  useEffect(() => {
    if (!aplica) return;
    let activo = true;
    listarNotificaciones({
      pagina,
      tamanoPagina: TAMANO_PAGINA,
      leida: soloSinLeer ? false : undefined,
    })
      .then((datos) => {
        if (!activo) return;
        const ultima = Math.max(1, Math.ceil(datos.total / datos.tamanoPagina));
        // Al marcar el último aviso de una página, esa página queda vacía: se vuelve a la anterior.
        if (datos.datos.length === 0 && pagina > ultima) {
          setPagina(ultima);
          return;
        }
        setRespuesta({ clave, datos });
      })
      .catch((err: unknown) => {
        if (!activo) return;
        // Si ya había avisos a la vista, se conservan junto al error.
        const error = mensajeDe(err, 'No se pudieron cargar los avisos');
        setRespuesta((anterior) => ({ clave, datos: anterior?.datos, error }));
      });
    return () => {
      activo = false;
    };
  }, [aplica, pagina, soloSinLeer, clave, latido]);

  /**
   * Marca un aviso como leído: actualiza la pantalla al instante y luego vuelve a consultar la API.
   *
   * Secuencia: [NOT-06.01] recorrido «Marcar el aviso como leído» (PATCH
   *   /api/notificaciones/:id/leida), paso 1 de 9.
   *   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
   *   Antes:   frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones), donde está el botón o el formulario
   *   Después: NOT-06.02 frontend/src/modules/notificaciones/api.ts:50 (marcarNotificacionLeida)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Notificaciones.
   */
  async function marcarLeida(id: string) {
    setMarcando(id);
    setErrorAlMarcar(null);
    try {
      await marcarNotificacionLeida(id);
      // Se refleja de inmediato y luego se confirma con la API.
      setRespuesta((r) =>
        r?.datos
          ? {
              ...r,
              datos: {
                ...r.datos,
                noLeidas: Math.max(0, r.datos.noLeidas - 1),
                datos: r.datos.datos.map((n) => (n.id === id ? { ...n, leida: true } : n)),
              },
            }
          : r,
      );
      setRecarga((n) => n + 1);
    } catch (err) {
      setErrorAlMarcar(mensajeDe(err, 'No se pudo marcar el aviso como leído'));
    } finally {
      setMarcando(null);
    }
  }

  // Sin sesión o con un rol que no aplica no se muestran avisos.
  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Mis avisos</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para ver tus avisos.
        </p>
      </section>
    );
  }
  if (!aplica) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-04</span>
        <h1>Mis avisos</h1>
        <p>Los avisos son de cada empresa: esta sección no aplica a tu rol.</p>
      </section>
    );
  }

  const datos = respuesta?.datos;
  // Solo se considera lista la respuesta que coincide con la clave actual; si no, se muestra "Cargando" sin borrar los avisos anteriores.
  const actual = respuesta?.clave === clave ? respuesta : null;
  const cargando = !actual;
  const error = actual?.error;
  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamanoPagina)) : 1;

  return (
    <section className="modulo">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-04</span>
          <h1>Mis avisos</h1>
        </div>
        {datos && (
          <p className="contador-avisos" role="status">
            {datos.noLeidas} sin leer
          </p>
        )}
      </div>

      <ComunicadosRecibidos />

      {/* Cambiar de pestaña vuelve a la página 1. */}
      <ul className="pestanas" aria-label="Filtrar avisos">
        {PESTANAS.map((p, i) => (
          <li key={p.etiqueta}>
            <button
              type="button"
              aria-pressed={i === pestana}
              onClick={() => {
                setPestana(i);
                setPagina(1);
              }}
            >
              {p.etiqueta}
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {errorAlMarcar && (
        <p className="mensaje-error" role="alert">
          {errorAlMarcar}
        </p>
      )}
      {cargando && !error && <p role="status">Cargando avisos…</p>}

      {datos && datos.datos.length === 0 && !cargando && (
        <p>{soloSinLeer ? 'No tienes avisos sin leer.' : 'Todavía no tienes avisos.'}</p>
      )}

      {datos && datos.datos.length > 0 && (
        <ul className="avisos" aria-label="Avisos" aria-busy={cargando}>
          {datos.datos.map((n) => (
            <li key={n.id} className={`aviso${n.leida ? '' : ' aviso-sin-leer'}`}>
              <div className="aviso-cabecera">
                <h2 className="aviso-titulo">{n.titulo}</h2>
                {!n.leida && <span className="estado">Sin leer</span>}
              </div>
              <p className="aviso-mensaje">{n.mensaje}</p>
              <p className="aviso-pie">
                <time dateTime={n.fechaCreacion}>{formatoFechaHora(n.fechaCreacion)}</time>
                {n.solicitudId && <Link to={`/solicitudes/${n.solicitudId}`}>Ver solicitud</Link>}
                {!n.leida && (
                  <button
                    type="button"
                    className="boton boton-secundario"
                    disabled={marcando === n.id}
                    onClick={() => void marcarLeida(n.id)}
                  >
                    Marcar como leída
                  </button>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}

      {/* La paginación solo aparece si hay más de una página. */}
      {datos && totalPaginas > 1 && (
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
