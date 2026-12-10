// Sección de MiEmpresa para listar y crear los usuarios de la empresa y cambiar sus roles.
// Diagramas: árbol de React (18), nodo UsuariosEmpresa.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ETIQUETA_ROL, type PerfilEmpresa, type Usuario } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { crearUsuario, listarUsuarios, modificarUsuario, type RolDeEmpresa } from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';

// Roles que se pueden asignar desde esta pantalla; ADMIN_PLATAFORMA queda fuera a propósito.
const ROLES_DE_EMPRESA: RolDeEmpresa[] = ['ADMIN_RRHH', 'TESORERIA', 'FINANZAS', 'EMPLEADO'];

/**
 * Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:66 (cargar)
 *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:88 (crear)
 *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:118 (cambiar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Usuarios y roles de la empresa (RF-EMR-03). En pyme, Tesorería y Finanzas se muestran como Administración y Gerencia.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   cargar(), línea 66: USU-01.01 «Listar los usuarios de la empresa», GET /api/empresas/:id/usuarios
 *   crear(), línea 88: USU-02.01 «Crear un usuario de la empresa», POST /api/empresas/:id/usuarios
 *   cambiar(), línea 118: USU-03.01 «Cambiar el rol o el estado de un usuario», PUT /api/empresas/:id/usuarios/:usuarioId
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/MiEmpresa.tsx:31 (MiEmpresa)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > MiEmpresa >
 *   UsuariosEmpresa («componente»).
 */
export function UsuariosEmpresa({
  empresaId,
  perfil,
  usuarioActualId,
}: {
  empresaId: string;
  perfil: PerfilEmpresa;
  usuarioActualId: string;
}) {
  // Nombre visible de cada rol: cambia según el perfil de la empresa (grande o pyme).
  const etiquetas = ETIQUETA_ROL[perfil];
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolDeEmpresa>('TESORERIA');
  // Solo se usa al crear un usuario con rol EMPLEADO: enlaza la cuenta con un empleado ya registrado.
  const [empleadoId, setEmpleadoId] = useState('');

  /**
   * Pide a la API la lista de usuarios de la empresa y la guarda para mostrarla; si falla, muestra
   * el error.
   *
   * Secuencia: [USU-01.01] recorrido «Listar los usuarios de la empresa» (GET
   *   /api/empresas/:id/usuarios), paso 1 de 14.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:35 (UsuariosEmpresa), donde está el botón o el formulario
   *   Después: USU-01.02 frontend/src/modules/empresas/api.ts:141 (listarUsuarios)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas > MiEmpresa >
   *   UsuariosEmpresa.
   */
  const cargar = useCallback(() => {
    listarUsuarios(empresaId)
      .then((p) => setUsuarios(p.datos))
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [empresaId]);

  // Se refresca la lista cada pocos segundos para ver usuarios creados o cambiados por otra persona.
  const latido = useLatido();
  useEffect(cargar, [cargar, latido]);

  /**
   * Crea un usuario con el correo y el rol elegidos (y su empleado si el rol es EMPLEADO), avisa
   * que recibirá un correo para definir su clave y recarga la lista.
   *
   * Secuencia: [USU-02.01] recorrido «Crear un usuario de la empresa» (POST
   *   /api/empresas/:id/usuarios), paso 1 de 23.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:35 (UsuariosEmpresa), donde está el botón o el formulario
   *   Después: USU-02.02 frontend/src/modules/empresas/api.ts:154 (crearUsuario)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas > MiEmpresa >
   *   UsuariosEmpresa.
   */
  async function crear(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      const u = await crearUsuario(empresaId, {
        email,
        rol,
        ...(rol === 'EMPLEADO' ? { empleadoId } : {}),
      });
      setAviso(`Usuario creado. ${u.email} recibirá un correo para definir su clave.`);
      setEmail('');
      setEmpleadoId('');
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  /**
   * Cambia el rol o el estado de un usuario y recarga la lista.
   *
   * Secuencia: [USU-03.01] recorrido «Cambiar el rol o el estado de un usuario» (PUT
   *   /api/empresas/:id/usuarios/:usuarioId), paso 1 de 14.
   *   Usuarios de la empresa (épica Gestión de empresas).
   *   Antes:   frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:35 (UsuariosEmpresa), donde está el botón o el formulario
   *   Después: USU-03.02 frontend/src/modules/empresas/api.ts:167 (modificarUsuario)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas > MiEmpresa >
   *   UsuariosEmpresa.
   */
  async function cambiar(u: Usuario, cambios: { rol?: RolDeEmpresa; activo?: boolean }) {
    setError(null);
    setAviso(null);
    try {
      await modificarUsuario(empresaId, u.id, cambios);
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo bloque" aria-labelledby="titulo-usuarios">
      <h2 id="titulo-usuarios">Usuarios de la empresa</h2>
      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="mensaje-ok" role="status">
          {aviso}
        </p>
      )}

      <div className="tabla-contenedor">
        <table className="tabla tabla-apilable">
          <thead>
            <tr>
              <th>Correo</th>
              <th>Rol</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {/* El rol de un EMPLEADO no se cambia aquí, ni el propio: se muestra como texto en vez de lista. */}
            {usuarios.map((u) => (
              <tr key={u.id}>
                <td data-etiqueta="Correo">{u.email}</td>
                <td data-etiqueta="Rol">
                  {u.rol === 'EMPLEADO' || u.id === usuarioActualId ? (
                    etiquetas[u.rol]
                  ) : (
                    <select
                      aria-label={`Rol de ${u.email}`}
                      value={u.rol}
                      onChange={(e) => cambiar(u, { rol: e.target.value as RolDeEmpresa })}
                    >
                      {ROLES_DE_EMPRESA.filter((r) => r !== 'EMPLEADO').map((r) => (
                        <option key={r} value={r}>
                          {etiquetas[r]}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td data-etiqueta="Estado">{u.activo ? 'Activo' : 'Inactivo'}</td>
                <td>
                  {/* Nadie puede desactivarse a sí mismo. */}
                  {u.id !== usuarioActualId && (
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => cambiar(u, { activo: !u.activo })}
                    >
                      {u.activo ? 'Desactivar' : 'Reactivar'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="bloque">Crear usuario</h3>
      <form className="formulario" onSubmit={crear}>
        <label>
          Correo
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Rol
          <select value={rol} onChange={(e) => setRol(e.target.value as RolDeEmpresa)}>
            {ROLES_DE_EMPRESA.map((r) => (
              <option key={r} value={r}>
                {etiquetas[r]}
              </option>
            ))}
          </select>
        </label>
        {/* El id del empleado solo se pide cuando el rol nuevo es EMPLEADO. */}
        {rol === 'EMPLEADO' && (
          <label>
            Id del empleado (módulo Empleados)
            <input required value={empleadoId} onChange={(e) => setEmpleadoId(e.target.value)} />
          </label>
        )}
        <button className="boton" type="submit">
          Crear usuario
        </button>
      </form>
    </section>
  );
}
