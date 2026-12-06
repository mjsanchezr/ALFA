import { Link } from 'react-router';
import { useSesion } from '../../empresas/useSesion';
import { GestionEmpleados } from './GestionEmpleados';
import { MiInformacion } from './MiInformacion';
import '../../empresas/empresas.css';
import '../empleados.css';

/**
 * Pantalla de CU-03 según el rol: el Administrador de RRHH gestiona los empleados de su empresa
 * y el empleado consulta sus propios datos y su saldo.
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
