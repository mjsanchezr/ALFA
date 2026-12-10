// Ruta /comunicados: el Administrador de RRHH crea, corrige y elimina comunicados para todo el personal de su empresa.
// Diagramas: árbol de React (18), nodos FormularioComunicado, NotificacionesRrhh.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import type { ComunicadoEnviado } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import {
  crearComunicado,
  eliminarComunicado,
  listarComunicadosEnviados,
  modificarComunicado,
} from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { ConfirmarAccion } from '../../../shared/componentes/ConfirmarAccion';
import { useSesion } from '../../empresas/useSesion';
import { formatoFechaHora } from '../formatoFechaHora';
import '../../empresas/empresas.css';
import '../../empleados/empleados.css';
import '../notificaciones.css';

/**
 * Texto para mostrar al usuario: el mensaje de la API o el indicado si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:229 (cargar)
 *   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:264 (crear)
 *   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:291 (modificar) y 1 más
 */
const mensajeDe = (err: unknown, porDefecto: string) =>
  err instanceof ErrorDeApi ? err.message : porDefecto;

/** Título y mensaje de una notificación, tal como se envían a la API. */
type DatosComunicado = { titulo: string; mensaje: string };

/** Textos del resumen que se muestra antes de guardar (solo al crear una notificación). */
type Confirmacion = {
  titulo: string;
  texto: string;
  textoConfirmar: string;
  textoCorregir: string;
};

/** Formulario de título y mensaje: sirve para crear y para corregir una notificación. */
// inicial: si viene, el formulario edita ese comunicado; si no, crea uno nuevo (y se vacía al guardar).
// confirmacion: si viene, al enviar se muestra un resumen y solo se guarda al confirmar.
// Secuencia: lo dibuja
//   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh)
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > NotificacionesRrhh >
//   FormularioComunicado («componente»).
function FormularioComunicado({
  inicial,
  textoBoton,
  confirmacion,
  onGuardar,
  onCancelar,
}: {
  inicial?: DatosComunicado;
  textoBoton: string;
  confirmacion?: Confirmacion;
  /** Guarda en la API y devuelve `true` si salió bien; si falla, el padre ya mostró el error. */
  onGuardar: (datos: DatosComunicado) => Promise<boolean>;
  onCancelar?: () => void;
}) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [mensaje, setMensaje] = useState(inicial?.mensaje ?? '');
  // Evita enviar dos veces mientras la API responde.
  const [guardando, setGuardando] = useState(false);
  // Datos ya recortados que esperan la confirmación (solo si hay `confirmacion`).
  const [porConfirmar, setPorConfirmar] = useState<DatosComunicado | null>(null);
  // Referencia al campo Título para devolverle el foco al volver del resumen.
  const campoTitulo = useRef<HTMLInputElement>(null);

  // Se recortan los espacios. Con `confirmacion` todavía no se guarda: primero se muestra el resumen.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:51 (FormularioComunicado)
  //   Después: frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:95 (guardar)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh >
  //   FormularioComunicado.
  function enviar(e: FormEvent) {
    e.preventDefault();
    const datos = { titulo: titulo.trim(), mensaje: mensaje.trim() };
    if (confirmacion) setPorConfirmar(datos);
    else void guardar(datos);
  }

  // Guarda y, si salió bien y es una notificación nueva, vacía el formulario. Si falla, el padre
  // muestra el error y se conserva lo escrito para poder reintentar.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:51 (FormularioComunicado)
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:80 (enviar)
  //   Después: frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:116 (volverAlFormulario)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh >
  //   FormularioComunicado.
  async function guardar(datos: DatosComunicado) {
    setGuardando(true);
    try {
      const guardado = await onGuardar(datos);
      if (guardado && !inicial) {
        setTitulo('');
        setMensaje('');
      }
    } finally {
      setGuardando(false);
      volverAlFormulario();
    }
  }

  // Cierra el resumen (si estaba abierto) y enfoca el título. `flushSync` muestra el formulario ya,
  // para que el foco no caiga en un elemento que aún no existe.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:51 (FormularioComunicado)
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:95 (guardar)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh >
  //   FormularioComunicado.
  function volverAlFormulario() {
    if (!porConfirmar) return;
    flushSync(() => setPorConfirmar(null));
    campoTitulo.current?.focus();
  }

  // Mientras se confirma, el resumen reemplaza al formulario; lo escrito se conserva en el estado.
  if (confirmacion && porConfirmar) {
    return (
      <ConfirmarAccion
        titulo={confirmacion.titulo}
        texto={confirmacion.texto}
        datos={[
          { etiqueta: 'Título', valor: porConfirmar.titulo },
          { etiqueta: 'Mensaje', valor: porConfirmar.mensaje },
        ]}
        textoConfirmar={confirmacion.textoConfirmar}
        textoCorregir={confirmacion.textoCorregir}
        ocupado={guardando}
        textoOcupado="Enviando…"
        onConfirmar={() => void guardar(porConfirmar)}
        onCorregir={volverAlFormulario}
      />
    );
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <label>
        Título
        <input
          ref={campoTitulo}
          required
          maxLength={200}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
      </label>
      <label>
        Mensaje
        <textarea
          required
          maxLength={2000}
          rows={4}
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
        />
      </label>
      <div className="acciones">
        <button className="boton" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : textoBoton}
        </button>
        {onCancelar && (
          <button type="button" className="boton boton-secundario" onClick={onCancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Épica Gestión de notificaciones (Brief v1.1): el Administrador de RRHH crea, consulta,
 * modifica y elimina notificaciones para todo el personal de su empresa.
 */
// ============================================================================
// [HU 3 Y HU 4 SPRINT 2: MODIFICAR Y ELIMINAR NOTIFICACIÓN (+ CREAR/CONSULTAR)]
// Ruta `/comunicados` (Rol: `ADMIN_RRHH`):
// - Tras el Login en `Ingresar.tsx`, RRHH hace clic en "Notificaciones" en el menú lateral (`Layout.tsx` + `navegacion.ts`) y salta aquí.
// - Recordatorio clave: lo que el Brief llama "Notificación" de RRHH, en el código se llama `comunicado`.
// Operaciones del flujo básico en esta pantalla:
// - Consultar enviadas (`cargar`): llama `listarComunicadosEnviados()` -> SALTA A `frontend/src/modules/notificaciones/api.ts`
// - Crear (`crear`):               llama `crearComunicado(datos)`      -> SALTA A `frontend/src/modules/notificaciones/api.ts`
// - [HU 3] Modificar (`modificar`): llama `modificarComunicado(id, ..)` -> SALTA A `frontend/src/modules/notificaciones/api.ts`
// - [HU 4] Eliminar (`eliminar`):   llama `eliminarComunicado(c.id)`    -> SALTA A `frontend/src/modules/notificaciones/api.ts`
// ============================================================================
// Pantalla: «Notificaciones al personal» / «Nueva notificación». En producción: /comunicados
//   (declarada en frontend/src/App.tsx:112).
//   Menú: «Notificaciones» (RRHH).
//   Historias que se ven aquí: Crear notificación, Consultar notificación, Modificar notificación,
//     Eliminar notificación.
// Acciones: lo que hace y el recorrido que sigue
//   cargar(), línea 229: NOT-02.01 «Listar las notificaciones enviadas», GET /api/comunicados
//   crear(), línea 264: NOT-01.01 «Enviar la notificación al personal», POST /api/comunicados
//   modificar(), línea 291: NOT-07.01 «Guardar los cambios de la notificación», PUT /api/comunicados/:id
//   eliminar(), línea 314: NOT-08.01 «Eliminar la notificación», DELETE /api/comunicados/:id
//   [INICIO HU] Aquí empieza la historia Crear notificación (HU 3 del primer Sprint, Gestión de
//     notificaciones). Sus tramos: NOT-01 Enviar la notificación al personal.
//   [INICIO HU] Aquí empieza la historia Modificar notificación (HU 3 del segundo Sprint, Gestión
//     de notificaciones). Sus tramos: NOT-07 Guardar los cambios de la notificación.
//   [INICIO HU] Aquí empieza la historia Eliminar notificación (HU 4 del segundo Sprint, Gestión de
//     notificaciones). Sus tramos: NOT-08 Eliminar la notificación.
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > NotificacionesRrhh («pantalla ·
//   /comunicados»).
export function NotificacionesRrhh() {
  const usuario = useSesion();
  // Solo ADMIN_RRHH gestiona comunicados; los demás roles ven un aviso con enlace a su bandeja.
  const esRrhh = usuario?.rol === 'ADMIN_RRHH';
  const [enviadas, setEnviadas] = useState<ComunicadoEnviado[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // editando: id del comunicado en edición; porEliminar: el comunicado pendiente de confirmar. Solo uno de los dos a la vez.
  const [editando, setEditando] = useState<string | null>(null);
  const [porEliminar, setPorEliminar] = useState<ComunicadoEnviado | null>(null);

  // useCallback + esRrhh: otros roles no consultan la API.
  // Secuencia: [NOT-02.01] recorrido «Listar las notificaciones enviadas» (GET /api/comunicados),
  //   paso 1 de 12.
  //   Historia Consultar notificación (Gestión de notificaciones, primer Sprint).
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh), donde está el botón o el formulario
  //   Después: NOT-02.02 frontend/src/modules/notificaciones/api.ts:76 (listarComunicadosEnviados)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh.
  const cargar = useCallback(() => {
    if (!esRrhh) return;
    listarComunicadosEnviados()
      .then((p) => setEnviadas(p.datos))
      .catch((err: unknown) =>
        setError(mensajeDe(err, 'No se pudieron cargar las notificaciones')),
      );
  }, [esRrhh]);

  // Se refresca la lista cada pocos segundos para ver cuántas personas ya leyeron cada comunicado.
  const latido = useLatido();
  useEffect(cargar, [cargar, latido]);

  // Este retorno va después de los hooks (React exige llamarlos siempre en el mismo orden).
  if (!esRrhh) {
    return (
      <section className="modulo">
        <span className="etiqueta">Gestión de notificaciones</span>
        <h1>Notificaciones al personal</h1>
        <p>
          Esta sección es del Administrador de RRHH. Tus notificaciones están en{' '}
          <Link to="/notificaciones">Avisos</Link>.
        </p>
      </section>
    );
  }

  // Envía la notificación ya confirmada e informa a cuántas personas llegó (nueva.destinatarios).
  // Devuelve si se envió: el formulario solo se vacía si salió bien; si falla, conserva lo escrito.
  // Secuencia: [NOT-01.01] recorrido «Enviar la notificación al personal» (POST /api/comunicados),
  //   paso 1 de 13.
  //   Historia Crear notificación (Gestión de notificaciones, primer Sprint).
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh), donde está el botón o el formulario
  //   Después: NOT-01.02 frontend/src/modules/notificaciones/api.ts:87 (crearComunicado)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh.
  async function crear(datos: DatosComunicado) {
    setError(null);
    setAviso(null);
    try {
      const nueva = await crearComunicado(datos);
      setAviso(
        `Notificación enviada a ${nueva.destinatarios} ${
          nueva.destinatarios === 1 ? 'persona' : 'personas'
        }.`,
      );
      cargar();
      return true;
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo enviar la notificación'));
      return false;
    }
  }

  // Guarda la corrección y cierra la edición; si falla, el formulario sigue abierto con lo escrito.
  // [HU 3 SPRINT 2: MODIFICAR NOTIFICACIÓN - PASO 1 FRONTEND]
  // Al guardar el formulario de edición -> SALTA A: `frontend/src/modules/notificaciones/api.ts` -> `modificarComunicado`
  // Secuencia: [NOT-07.01] recorrido «Guardar los cambios de la notificación» (PUT
  //   /api/comunicados/:id), paso 1 de 17.
  //   Historia Modificar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh), donde está el botón o el formulario
  //   Después: NOT-07.02 frontend/src/modules/notificaciones/api.ts:100 (modificarComunicado)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh.
  async function modificar(id: string, datos: DatosComunicado) {
    setError(null);
    setAviso(null);
    try {
      await modificarComunicado(id, datos);
      setEditando(null);
      setAviso('Notificación corregida. El personal ve la versión nueva.');
      cargar();
      return true;
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo modificar la notificación'));
      return false;
    }
  }

  // [HU 4 SPRINT 2: ELIMINAR NOTIFICACIÓN - PASO 1 FRONTEND]
  // Tras confirmar en el diálogo "¿Eliminar «...»?" -> SALTA A: `frontend/src/modules/notificaciones/api.ts` -> `eliminarComunicado`
  // Secuencia: [NOT-08.01] recorrido «Eliminar la notificación» (DELETE /api/comunicados/:id), paso
  //   1 de 15.
  //   Historia Eliminar notificación (Gestión de notificaciones, segundo Sprint).
  //   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211 (NotificacionesRrhh), donde está el botón o el formulario
  //   Después: NOT-08.02 frontend/src/modules/notificaciones/api.ts:113 (eliminarComunicado)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > NotificacionesRrhh.
  async function eliminar(c: ComunicadoEnviado) {
    setPorEliminar(null);
    setError(null);
    setAviso(null);
    try {
      await eliminarComunicado(c.id);
      setAviso(`Notificación eliminada: ${c.titulo}.`);
      cargar();
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo eliminar la notificación'));
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">Gestión de notificaciones</span>
      <h1>Notificaciones al personal</h1>
      <p>Lo que escribas aquí le llega a todo el personal de tu empresa, en «Avisos».</p>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="mensaje-ok" role="status">
          {aviso}
        </p>
      )}

      <h2 className="bloque">Nueva notificación</h2>
      <FormularioComunicado
        textoBoton="Enviar a todo el personal"
        confirmacion={{
          titulo: '¿Enviar esta notificación a todo el personal?',
          texto:
            'Revisa el texto. Al confirmar, le llega a todo el personal de tu empresa en «Avisos».',
          textoConfirmar: 'Sí, enviar',
          textoCorregir: 'Corregir',
        }}
        onGuardar={crear}
      />

      {/* Confirmación antes de eliminar: el comunicado dejaría de verse para todo el personal. */}
      {porEliminar && (
        <section
          className="panel panel-confirmacion"
          role="alertdialog"
          aria-labelledby="titulo-eliminar-notificacion"
        >
          <h2 id="titulo-eliminar-notificacion">¿Eliminar «{porEliminar.titulo}»?</h2>
          <p>Dejará de verse en la bandeja de todo el personal.</p>
          <div className="acciones">
            <button type="button" className="boton" onClick={() => void eliminar(porEliminar)}>
              Sí, eliminar
            </button>
            <button
              type="button"
              className="boton boton-secundario"
              onClick={() => setPorEliminar(null)}
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      <h2 className="bloque">Enviadas</h2>
      {enviadas.length === 0 && <p>Todavía no has enviado notificaciones.</p>}
      {enviadas.length > 0 && (
        <ul className="avisos" aria-label="Notificaciones enviadas">
          {enviadas.map((c) => (
            <li key={c.id} className="aviso">
              {/* El comunicado en edición se muestra como formulario; los demás, como tarjeta. */}
              {editando === c.id ? (
                <FormularioComunicado
                  inicial={{ titulo: c.titulo, mensaje: c.mensaje }}
                  textoBoton="Guardar cambios"
                  onGuardar={(datos) => modificar(c.id, datos)}
                  onCancelar={() => setEditando(null)}
                />
              ) : (
                <>
                  <div className="aviso-cabecera">
                    <h3 className="aviso-titulo">{c.titulo}</h3>
                    <span className="estado">
                      Leída por {c.lecturas} de {c.destinatarios}
                    </span>
                  </div>
                  <p className="aviso-mensaje">{c.mensaje}</p>
                  <p className="aviso-pie">
                    <time dateTime={c.fechaCreacion}>{formatoFechaHora(c.fechaCreacion)}</time>
                    {c.fechaEdicion && <span>(editada)</span>}
                    <button
                      type="button"
                      className="boton boton-secundario"
                      aria-label={`Modificar ${c.titulo}`}
                      onClick={() => {
                        setPorEliminar(null);
                        setEditando(c.id);
                      }}
                    >
                      Modificar
                    </button>
                    <button
                      type="button"
                      className="boton boton-secundario"
                      aria-label={`Eliminar ${c.titulo}`}
                      onClick={() => {
                        setEditando(null);
                        setPorEliminar(c);
                      }}
                    >
                      Eliminar
                    </button>
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
