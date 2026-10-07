import { Link } from 'react-router';
import type { SolicitudDeAnticipo } from '@alfa/shared';
import { etiquetaCausal, etiquetaEstado, formatoFecha, formatoMonto } from './formato';

export function EstadoSolicitud({ estado }: { estado: SolicitudDeAnticipo['estado'] }) {
  return <span className={`estado estado-${estado}`}>{etiquetaEstado(estado)}</span>;
}

/** Tabla de solicitudes; en pantallas angostas cada fila se muestra como tarjeta. */
export function ListaSolicitudes({
  solicitudes,
  mostrarEmpleado,
}: {
  solicitudes: SolicitudDeAnticipo[];
  mostrarEmpleado: boolean;
}) {
  if (solicitudes.length === 0) return <p>No hay solicitudes para mostrar.</p>;
  return (
    <div className="tabla-contenedor">
      <table className="tabla tabla-solicitudes">
        <thead>
          <tr>
            <th>Fecha</th>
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
              <td>
                <Link to={`/solicitudes/${s.id}`}>{formatoFecha(s.fechaCreacion)}</Link>
              </td>
              {mostrarEmpleado && (
                <td>{s.empleado ? `${s.empleado.nombre} · ${s.empleado.cedula}` : '—'}</td>
              )}
              <td>{etiquetaCausal(s.causal)}</td>
              <td className="monto">{formatoMonto(s.montoSolicitado)}</td>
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
