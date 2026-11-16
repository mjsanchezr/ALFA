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
