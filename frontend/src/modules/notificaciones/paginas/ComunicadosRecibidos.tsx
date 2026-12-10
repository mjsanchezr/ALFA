// Bloque de la bandeja de avisos con los comunicados que RRHH envió a toda la empresa. Lo muestra Notificaciones.tsx.
// Diagramas: árbol de React (18), nodo ComunicadosRecibidos.
import { useEffect, useState } from 'react';
import type { ComunicadoRecibido } from '@alfa/shared';
import { listarComunicadosRecibidos, marcarComunicadoLeido } from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { formatoFechaHora } from '../formatoFechaHora';

/** Solo se aceptan respuestas con la forma de una notificación de RRHH. */
// Se descarta lo que no tenga la forma esperada para que un dato mal formado no rompa la pantalla.
// Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
//   Antes:   frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32 (ComunicadosRecibidos)
const esComunicado = (c: unknown): c is ComunicadoRecibido =>
  typeof c === 'object' &&
  c !== null &&
  typeof (c as ComunicadoRecibido).id === 'string' &&
  typeof (c as ComunicadoRecibido).leido === 'boolean';

/**
 * Historia «Consultar notificación» para el personal: las notificaciones que RRHH envió a toda
 * la empresa, separadas de los avisos de las solicitudes. Si no hay, no ocupa espacio.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [NOT-03.01] «Listar las notificaciones recibidas», GET /api/comunicados/recibidos
 *     Después: NOT-03.02 frontend/src/modules/notificaciones/api.ts:127 (listarComunicadosRecibidos)
 *   marcarLeido(), línea 62: NOT-04.01 «Marcar la notificación como leída», PATCH /api/comunicados/:id/leido
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76 (Notificaciones)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Notificaciones >
 *   ComunicadosRecibidos («componente»).
 */
export function ComunicadosRecibidos() {
  const [comunicados, setComunicados] = useState<ComunicadoRecibido[]>([]);
  // recarga cambia tras marcar un comunicado y vuelve a pedir la lista a la API.
  const [recarga, setRecarga] = useState(0);
  // El latido vuelve a pedir la lista cada pocos segundos: los comunicados nuevos aparecen solos.
  const latido = useLatido();

  // Carga los comunicados. "vigente" evita guardar una respuesta tardía si el componente ya se desmontó o hubo otra consulta.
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

  // Se marca como leído en pantalla al instante (sin esperar a la API) y luego se vuelve a cargar la lista real.
  // Secuencia: [NOT-04.01] recorrido «Marcar la notificación como leída» (PATCH
  //   /api/comunicados/:id/leido), paso 1 de 10.
  //   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
  //   Antes:   frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32 (ComunicadosRecibidos), donde está el botón o el formulario
  //   Después: NOT-04.02 frontend/src/modules/notificaciones/api.ts:141 (marcarComunicadoLeido)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Notificaciones >
  //   ComunicadosRecibidos.
  async function marcarLeido(id: string) {
    setComunicados((lista) => lista.map((c) => (c.id === id ? { ...c, leido: true } : c)));
    try {
      await marcarComunicadoLeido(id);
    } finally {
      setRecarga((n) => n + 1);
    }
  }

  // Sin comunicados, el componente no dibuja nada.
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
