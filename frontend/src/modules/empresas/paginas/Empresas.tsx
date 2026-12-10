// Ruta /empresas: elige la pantalla de empresas que corresponde al rol de quien entró.
// Diagramas: árbol de React (18), nodo Empresas.
import { Link } from 'react-router';
import { AdministrarEmpresas } from './AdministrarEmpresas';
import { MiEmpresa } from './MiEmpresa';
import { useSesion } from '../useSesion';
import '../empresas.css';

/**
 * Pantalla de CU-02: según el rol, administra las empresas o la configuración de la propia.
 *
 * Pantalla: «Empresas y seguridad». En producción: /empresas (declarada en
 *   frontend/src/App.tsx:104).
 *   Menú: «Mi empresa» (RRHH); «Empresas cliente» (Administrador de la plataforma).
 *   Historias que se ven aquí: Registrar empresa, Consultar empresa, Modificar empresa, Eliminar
 *     empresa.
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas («pantalla · /empresas»).
 */
export function Empresas() {
  const usuario = useSesion();

  // Los demás roles (empleado, tesorería, finanzas) no administran empresas: ven el aviso del final.
  // Sin sesión se invita a ingresar (la ruta ya está protegida; esto cubre el instante tras cerrar sesión).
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
  // [FLUJO BÁSICO - ENTRADA A /empresas]
  // - `ADMIN_PLATAFORMA` salta aquí directamente tras el Login (`Ingresar.tsx` -> `App.tsx` -> `navegacion.ts`)
  //   -> renderiza `<AdministrarEmpresas />` (`AdministrarEmpresas.tsx`) para [HU 7: Modificar empresa] y [HU 8: Eliminar empresa].
  // - `ADMIN_RRHH` llega aquí desde "Mi empresa" del menú lateral -> renderiza `<MiEmpresa />` (`MiEmpresa.tsx`, solo lectura en Sprint 2).
  // ADMIN_PLATAFORMA ve todas las empresas; ADMIN_RRHH solo la suya (empresaId viene en el usuario).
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
