// Paso de confirmación antes de guardar (regla del curso: nada se guarda sin que la persona lo confirme).
// Diagramas: árbol de React (18), nodo ConfirmarAccion.
// Lo usan Registrar empresa (AdministrarEmpresas), Crear notificación (NotificacionesRrhh) y
// Enviar o descartar una solicitud (DetalleSolicitud).
import { Fragment, useEffect, useId, useRef, type ReactNode } from 'react';

/** Una fila del resumen: la etiqueta (`dt`) y el dato que se va a guardar (`dd`). */
export interface DatoResumen {
  etiqueta: string;
  valor: ReactNode;
}

/**
 * Resumen de lo que se va a guardar con dos botones: confirmar (guarda) y corregir (vuelve sin
 * guardar). Es un `alertdialog` con el título como pregunta; al aparecer, el foco pasa al botón de
 * confirmar para que Enter confirme. Mientras se espera a la API (`ocupado`) los botones se bloquean.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104 (AdministrarEmpresas)
 *   Antes:   frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:51 (FormularioComunicado)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud >
 *   AccionesBorrador > ConfirmarAccion («componente»).
 */
export function ConfirmarAccion({
  titulo,
  texto,
  datos = [],
  textoConfirmar,
  textoCorregir,
  ocupado = false,
  textoOcupado,
  onConfirmar,
  onCorregir,
}: {
  /** Pregunta que encabeza el resumen, por ejemplo «¿Registrar la empresa X?». */
  titulo: string;
  /** Explicación opcional bajo el título: qué pasa al confirmar. */
  texto?: string;
  /** Datos del resumen; sin datos solo se muestra la pregunta (por ejemplo, al descartar). */
  datos?: DatoResumen[];
  textoConfirmar: string;
  textoCorregir: string;
  ocupado?: boolean;
  /** Texto del botón de confirmar mientras se guarda; sin él, el botón conserva su texto. */
  textoOcupado?: string;
  onConfirmar: () => void;
  onCorregir: () => void;
}) {
  // `id` único para enlazar el diálogo con su título y su explicación (accesibilidad).
  const id = useId();
  // Referencia al botón de confirmar para poder darle el foco.
  const confirmar = useRef<HTMLButtonElement>(null);
  // Al aparecer el resumen, el foco pasa al botón de confirmar (Enter confirma).
  useEffect(() => {
    confirmar.current?.focus();
  }, []);

  return (
    <div
      className="panel panel-confirmacion"
      role="alertdialog"
      aria-labelledby={`${id}-titulo`}
      aria-describedby={texto ? `${id}-texto` : undefined}
    >
      <h3 id={`${id}-titulo`}>{titulo}</h3>
      {texto && <p id={`${id}-texto`}>{texto}</p>}
      {datos.length > 0 && (
        <dl className="ficha">
          {/* `Fragment` agrupa cada par sin agregar una caja que rompa la cuadrícula de `.ficha`. */}
          {datos.map((d) => (
            <Fragment key={d.etiqueta}>
              <dt>{d.etiqueta}</dt>
              <dd>{d.valor}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      <div className="acciones">
        <button
          type="button"
          className="boton"
          ref={confirmar}
          onClick={onConfirmar}
          disabled={ocupado}
        >
          {ocupado && textoOcupado ? textoOcupado : textoConfirmar}
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          onClick={onCorregir}
          disabled={ocupado}
        >
          {textoCorregir}
        </button>
      </div>
    </div>
  );
}
