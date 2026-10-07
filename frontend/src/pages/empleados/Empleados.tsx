import { Link } from 'react-router';
import { useSesion } from '../empresas/useSesion';
import { GestionEmpleados } from './GestionEmpleados';
import './empleados.css';

/** Pantalla de CU-03: el Administrador de RRHH gestiona los empleados de su empresa. */
export function Empleados() {
  const usuario = useSesion();

  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-03</span>
        <h1>Empleados</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para gestionar los empleados de tu empresa.
        </p>
      </section>
    );
  }

  if (usuario.rol === 'ADMIN_RRHH' && usuario.empresaId) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-03</span>
        <h1>Empleados</h1>
        <GestionEmpleados />
      </section>
    );
  }

  return (
    <section className="modulo">
      <span className="etiqueta">CU-03</span>
      <h1>Empleados</h1>
      <p>Esta sección es para el Administrador de RRHH de la empresa.</p>
    </section>
  );
}
