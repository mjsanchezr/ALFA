// Ruta /comunicados: el Administrador de RRHH crea, corrige y elimina comunicados para todo el personal de su empresa.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import { useSesion } from '../../empresas/useSesion';
import { formatoFechaHora } from '../formatoFechaHora';
import '../../empresas/empresas.css';
import '../../empleados/empleados.css';
import '../notificaciones.css';

/** Texto para mostrar al usuario: el mensaje de la API o el indicado si no hubo conexión. */
const mensajeDe = (err: unknown, porDefecto: string) =>
  err instanceof ErrorDeApi ? err.message : porDefecto;

/** Formulario de título y mensaje: sirve para crear y para corregir una notificación. */
// inicial: si viene, el formulario edita ese comunicado; si no, crea uno nuevo (y se vacía al guardar).
function FormularioComunicado({
  inicial,
  textoBoton,
  onGuardar,
  onCancelar,
}: {
  inicial?: { titulo: string; mensaje: string };
  textoBoton: string;
  onGuardar: (datos: { titulo: string; mensaje: string }) => Promise<void>;
  onCancelar?: () => void;
}) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [mensaje, setMensaje] = useState(inicial?.mensaje ?? '');
  // Evita enviar dos veces mientras la API responde.
  const [guardando, setGuardando] = useState(false);

  // Se recortan los espacios; si onGuardar falla, el padre muestra el error y el formulario conserva lo escrito.
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    try {
      await onGuardar({ titulo: titulo.trim(), mensaje: mensaje.trim() });
      if (!inicial) {
        setTitulo('');
        setMensaje('');
      }
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <label>
        Título
        <input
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

  // Tras enviar se informa a cuántas personas llegó (nueva.destinatarios).
  async function crear(datos: { titulo: string; mensaje: string }) {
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
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo enviar la notificación'));
    }
  }

  async function modificar(id: string, datos: { titulo: string; mensaje: string }) {
    setError(null);
    setAviso(null);
    try {
      await modificarComunicado(id, datos);
      setEditando(null);
      setAviso('Notificación corregida. El personal ve la versión nueva.');
      cargar();
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo modificar la notificación'));
    }
  }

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
      <FormularioComunicado textoBoton="Enviar a todo el personal" onGuardar={crear} />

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
