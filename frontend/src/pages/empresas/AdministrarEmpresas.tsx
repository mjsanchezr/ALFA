import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Empresa, PerfilEmpresa } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { desactivarEmpresa, listarEmpresas, registrarEmpresa } from '../../api/empresas';
import { useLatido } from '../../hooks/useLatido';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/** Registro, consulta y desactivación de empresas (UC-02.1). Solo el administrador de la plataforma. */
export function AdministrarEmpresas() {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [rif, setRif] = useState('');
  const [perfil, setPerfil] = useState<PerfilEmpresa>('GRANDE');
  const [emailRrhh, setEmailRrhh] = useState('');

  const cargar = useCallback(() => {
    listarEmpresas()
      .then((p) => setEmpresas(p.datos))
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, []);

  const latido = useLatido();
  useEffect(cargar, [cargar, latido]);

  async function registrar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      const empresa = await registrarEmpresa({
        nombre,
        rif,
        perfil,
        adminRrhh: { email: emailRrhh },
      });
      setAviso(
        `${empresa.nombre} registrada. ${emailRrhh} recibirá un correo para definir su clave.`,
      );
      setNombre('');
      setRif('');
      setEmailRrhh('');
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  async function desactivar(empresa: Empresa) {
    if (!window.confirm(`¿Desactivar ${empresa.nombre}? Sus usuarios no podrán ingresar.`)) return;
    try {
      await desactivarEmpresa(empresa.id);
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">CU-02</span>
      <h1>Empresas cliente</h1>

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
        <table className="tabla">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>RIF</th>
              <th>Perfil</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {empresas.map((e) => (
              <tr key={e.id}>
                <td>{e.nombre}</td>
                <td>{e.rif}</td>
                <td>{e.perfil === 'GRANDE' ? 'Grande' : 'Pyme'}</td>
                <td>{e.activa ? 'Activa' : 'Inactiva'}</td>
                <td>
                  {e.activa && (
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => desactivar(e)}
                    >
                      Desactivar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="bloque">Registrar empresa</h2>
      <form className="formulario" onSubmit={registrar}>
        <label>
          Nombre
          <input
            required
            maxLength={200}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </label>
        <label>
          RIF
          <input
            required
            placeholder="J-12345678-9"
            pattern="[JGVEPjgvep]-\d{8}-\d"
            value={rif}
            onChange={(e) => setRif(e.target.value)}
          />
        </label>
        <label>
          Perfil
          <select value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilEmpresa)}>
            <option value="GRANDE">Grande (más de 30 personas)</option>
            <option value="PYME">Pyme</option>
          </select>
        </label>
        <label>
          Correo del primer Administrador de RRHH
          <input
            type="email"
            required
            value={emailRrhh}
            onChange={(e) => setEmailRrhh(e.target.value)}
          />
        </label>
        <button className="boton" type="submit">
          Registrar
        </button>
      </form>
    </section>
  );
}
