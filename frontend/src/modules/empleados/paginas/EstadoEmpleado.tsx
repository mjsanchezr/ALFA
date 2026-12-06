// Reutiliza las clases `.estado` de solicitudes para que la etiqueta se vea igual en todo ALFA.
// Se usa en la lista de gestión y en la ficha del empleado.
import '../../solicitudes/solicitudes.css';
import '../empleados.css';

/** Etiqueta de estado del empleado: nunca se muestra el booleano a secas. */
export function EstadoEmpleado({ activo }: { activo: boolean }) {
  return (
    <span className={`estado estado-${activo ? 'ACTIVO' : 'INACTIVO'}`}>
      {activo ? 'Activo' : 'Inactivo'}
    </span>
  );
}
