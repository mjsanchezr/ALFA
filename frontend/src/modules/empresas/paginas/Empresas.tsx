import { Link } from 'react-router';
import { AdministrarEmpresas } from './AdministrarEmpresas';
import { MiEmpresa } from './MiEmpresa';
import { useSesion } from '../useSesion';
import '../empresas.css';

/** Pantalla de CU-02: según el rol, administra las empresas o la configuración de la propia. */
export function Empresas() {
  const usuario = useSesion();

  if (!usuario) {
    return (
      <section className="modulo">
        <span className="etiqueta">CU-02</span>
        <h1>Empresas y seguridad</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para administrar empresas o la configuración de
          la tuya.
        </p>
      </section>
    );
  }
  if (usuario.rol === 'ADMIN_PLATAFORMA') return <AdministrarEmpresas />;
  if (usuario.rol === 'ADMIN_RRHH' && usuario.empresaId) {
    return <MiEmpresa empresaId={usuario.empresaId} usuarioId={usuario.id} />;
  }
  return (
    <section className="modulo">
      <h1>Empresas y seguridad</h1>
      <p>Esta sección es para el Administrador de RRHH y el administrador de la plataforma.</p>
    </section>
  );
}
