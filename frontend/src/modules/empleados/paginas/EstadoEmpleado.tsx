// Reutiliza las clases `.estado` de solicitudes para que la etiqueta se vea igual en todo ALFA.
// Diagramas: árbol de React (18), nodo EstadoEmpleado.
// Se usa en la lista de gestión y en la ficha del empleado.
import '../../solicitudes/solicitudes.css';
import '../empleados.css';

/**
 * Etiqueta de estado del empleado: nunca se muestra el booleano a secas.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 *   Antes:   frontend/src/modules/empleados/paginas/MiInformacion.tsx:47 (MiInformacion)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > GestionEmpleados >
 *   EstadoEmpleado («componente»).
 */
export function EstadoEmpleado({ activo }: { activo: boolean }) {
  return (
    <span className={`estado estado-${activo ? 'ACTIVO' : 'INACTIVO'}`}>
      {activo ? 'Activo' : 'Inactivo'}
    </span>
  );
}
