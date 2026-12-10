/**
 * Pantalla de empleados según el rol: RRHH gestiona los empleados de su empresa, el empleado
 * consulta sus datos y su saldo, y los demás roles ven un aviso.
 *
 * Diagramas: árbol de React (18), nodo Empleados.
 */
import { Link } from 'react-router';
import { useSesion } from '../../empresas/useSesion';
import { GestionEmpleados } from './GestionEmpleados';
import { MiInformacion } from './MiInformacion';
import '../../empresas/empresas.css';
import '../empleados.css';

/**
 * Pantalla de CU-03 según el rol: el Administrador de RRHH gestiona los empleados de su empresa
 * y el empleado consulta sus propios datos y su saldo.
 *
 * Pantalla: «Empleados». En producción: /empleados (declarada en frontend/src/App.tsx:106).
 *   Menú: «Mi información» (Empleado); «Empleados» (RRHH).
 *   Historias que se ven aquí: Registrar empleado, Consultar empleado, Modificar empleado, Eliminar
 *     empleado, Consultar empresa.
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados («pantalla ·
 *   /empleados»).
 */
export function Empleados() {
  const usuario = useSesion();

  // Sin sesión no se sabe qué mostrar: se invita a iniciar sesión.
  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-03</span>
        <h1>Empleados</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para gestionar los empleados de tu empresa o
          consultar tus datos y tu saldo.
        </p>
      </section>
    );
  }
  // [FLUJO BÁSICO - ENTRADA A /empleados]
  // - Si entra `ADMIN_RRHH` (desde opción "Empleados" del menú lateral en `Layout.tsx`) -> SALTA A: `GestionEmpleados.tsx` [HU 5 y HU 6 Sprint 2].
  // - Si entra `EMPLEADO` (desde opción "Mi información" del menú) -> SALTA A: `MiInformacion.tsx`.
  // Cada rol ve una pantalla distinta; el resto (Tesorería, Finanzas) no tiene datos de empleados aquí.
  if (usuario.rol === 'ADMIN_RRHH') return <GestionEmpleados />;
  if (usuario.rol === 'EMPLEADO') return <MiInformacion empleadoId={usuario.empleadoId} />;
  return (
    <section className="modulo">
      <h1>Empleados</h1>
      <p>
        Los datos de los empleados son de cada empresa: esta sección no aplica a tu rol. La gestiona
        el Administrador de RRHH y cada empleado ve solo los suyos.
      </p>
    </section>
  );
}
