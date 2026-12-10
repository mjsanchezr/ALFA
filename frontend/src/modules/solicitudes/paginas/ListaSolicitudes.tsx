/**
 * Tabla de solicitudes y etiqueta de estado. La usa `Solicitudes.tsx` (listado de cada rol) y el
 * detalle para mostrar el estado actual.
 *
 * Diagramas: árbol de React (18), nodos EstadoSolicitud, ListaSolicitudes.
 */
import { Link } from 'react-router';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import { etiquetaCausal, etiquetaEstado, formatoFecha, formatoMonto } from '../formato';

/**
 * Etiqueta de color con el nombre legible del estado (BORRADOR, ENVIADA, EN_REVISION, APROBADA...).
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   frontend/src/modules/solicitudes/paginas/ListaSolicitudes.tsx:33 (ListaSolicitudes)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Solicitudes > ListaSolicitudes >
 *   EstadoSolicitud («componente»).
 */
export function EstadoSolicitud({ estado }: { estado: SolicitudDeAnticipo['estado'] }) {
  return <span className={`estado estado-${estado}`}>{etiquetaEstado(estado)}</span>;
}

/**
 * Tabla de solicitudes; en pantallas angostas cada fila se muestra como tarjeta.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:73 (Solicitudes)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Solicitudes > ListaSolicitudes
 *   («componente»).
 */
export function ListaSolicitudes({
  solicitudes,
  mostrarEmpleado,
}: {
  solicitudes: SolicitudDeAnticipo[];
  mostrarEmpleado: boolean;
}) {
  // Lista vacía: mensaje en lugar de una tabla sin filas.
  if (solicitudes.length === 0) {
    return <p className="vacio">No hay solicitudes para mostrar.</p>;
  }
  return (
    <div className="tabla-contenedor">
      <table className="tabla tabla-solicitudes">
        <thead>
          <tr>
            <th>Fecha</th>
            {/* La columna Empleado solo la ven quienes revisan solicitudes ajenas (RRHH, Tesorería, Finanzas); el empleado ve solo las suyas. */}
            {mostrarEmpleado && <th>Empleado</th>}
            <th>Causal</th>
            <th>Solicitado</th>
            <th>Aprobable</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {solicitudes.map((s) => (
            <tr key={s.id}>
              {/* La fecha es el enlace al detalle de la solicitud. */}
              <td className="celda-fecha">
                <Link to={`/solicitudes/${s.id}`}>{formatoFecha(s.fechaCreacion)}</Link>
              </td>
              {mostrarEmpleado && (
                <td className="celda-persona">
                  {s.empleado ? (
                    <>
                      <span className="persona-nombre">{s.empleado.nombre}</span>
                      <span className="persona-detalle">{s.empleado.cedula}</span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              )}
              <td>{etiquetaCausal(s.causal)}</td>
              <td className="monto">{formatoMonto(s.montoSolicitado)}</td>
              {/* Aprobable: lo que la política permite (tope del 75 %, LOTTT Art. 144) según el cálculo de la API. */}
              <td className="monto">{formatoMonto(s.montoAprobable)}</td>
              <td>
                <EstadoSolicitud estado={s.estado} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
