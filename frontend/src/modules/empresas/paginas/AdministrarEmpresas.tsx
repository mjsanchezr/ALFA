// Pantalla del administrador de la plataforma para gestionar las empresas cliente. La muestra Empresas.tsx según el rol.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Empresa, PerfilEmpresa } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { desactivarEmpresa, listarEmpresas, registrarEmpresa } from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { DetalleEmpresa } from './DetalleEmpresa';

/** Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión. */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Confirmación de la historia «Eliminar empresa»: se escribe el nombre de la empresa para
 * evitar dar de baja otra por error. No se borra nada: queda inactiva con su historial.
 */
function PanelBaja({
  empresa,
  onConfirmar,
  onCancelar,
}: {
  empresa: Empresa;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  // Texto que el administrador escribe; el botón se habilita solo si es igual al nombre.
  const [escrito, setEscrito] = useState('');
  const coincide = escrito.trim() === empresa.nombre;
  return (
    <section
      className="panel panel-confirmacion"
      role="alertdialog"
      aria-labelledby="titulo-baja-empresa"
      aria-describedby="texto-baja-empresa"
    >
      <h2 id="titulo-baja-empresa">¿Dar de baja a {empresa.nombre}?</h2>
      <p id="texto-baja-empresa">
        Sus usuarios ya no podrán ingresar. No se borra nada: se conservan sus solicitudes y su
        historial.
      </p>
      <label>
        Escribe el nombre de la empresa para confirmar
        <input autoFocus value={escrito} onChange={(e) => setEscrito(e.target.value)} />
      </label>
      <div className="acciones">
        <button type="button" className="boton" disabled={!coincide} onClick={onConfirmar}>
          Sí, dar de baja
        </button>
        <button type="button" className="boton boton-secundario" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </section>
  );
}

/** Registro, consulta y desactivación de empresas (UC-02.1). Solo el administrador de la plataforma. */
export function AdministrarEmpresas() {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [rif, setRif] = useState('');
  const [perfil, setPerfil] = useState<PerfilEmpresa>('GRANDE');
  const [emailRrhh, setEmailRrhh] = useState('');
  const [seleccionada, setSeleccionada] = useState<Empresa | null>(null);
  const [porDarDeBaja, setPorDarDeBaja] = useState<Empresa | null>(null);

  // useCallback mantiene la misma función entre renders para poder usarla como dependencia del efecto.
  const cargar = useCallback(() => {
    listarEmpresas()
      .then((p) => setEmpresas(p.datos))
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, []);

  // El efecto vuelve a cargar la lista al montar y cada vez que cambia el latido (actualización automática).
  const latido = useLatido();
  useEffect(cargar, [cargar, latido]);

  // Registra la empresa; si la API rechaza (RIF repetido, por ejemplo) se muestra su mensaje y se conserva lo escrito.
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

  // Se cierra el panel antes de llamar a la API. Si la ficha abierta es de esta empresa, se cierra.
  async function desactivar(empresa: Empresa) {
    setPorDarDeBaja(null);
    try {
      await desactivarEmpresa(empresa.id);
      setAviso(`${empresa.nombre} quedó dada de baja.`);
      if (seleccionada?.id === empresa.id) setSeleccionada(null);
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">Gestión de empresas</span>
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

      {/* Solo uno de los dos paneles (ficha o confirmación de baja) está abierto a la vez. */}
      {seleccionada && (
        <DetalleEmpresa
          key={seleccionada.id}
          empresa={seleccionada}
          onGuardada={(e) => {
            setSeleccionada(e);
            cargar();
          }}
          onCerrar={() => setSeleccionada(null)}
        />
      )}
      {porDarDeBaja && (
        <PanelBaja
          empresa={porDarDeBaja}
          onConfirmar={() => desactivar(porDarDeBaja)}
          onCancelar={() => setPorDarDeBaja(null)}
        />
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
                <td className="acciones-fila">
                  <button
                    type="button"
                    className="boton boton-secundario"
                    aria-label={`Ver y modificar ${e.nombre}`}
                    onClick={() => {
                      setPorDarDeBaja(null);
                      setSeleccionada(e);
                    }}
                  >
                    Ver y modificar
                  </button>
                  {/* Una empresa ya inactiva no se puede desactivar de nuevo. */}
                  {e.activa && (
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => {
                        setSeleccionada(null);
                        setPorDarDeBaja(e);
                      }}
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

      {/* El RIF se valida con el patrón del navegador (letra-8 dígitos-dígito); la API vuelve a validarlo. */}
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
