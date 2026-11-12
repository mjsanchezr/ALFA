import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Empresa, PerfilEmpresa } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { modificarEmpresa } from '../../api/empresas';
import { TiposDeAnticipo } from './TiposDeAnticipo';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Historia «Modificar empresa»: el administrador de la plataforma cambia los datos de una
 * empresa cliente y configura sus tipos de anticipo (antes lo hacía RRHH; Brief v1.1).
 */
export function DetalleEmpresa({
  empresa,
  onGuardada,
  onCerrar,
}: {
  empresa: Empresa;
  onGuardada: (empresa: Empresa) => void;
  onCerrar: () => void;
}) {
  const [nombre, setNombre] = useState(empresa.nombre);
  const [perfil, setPerfil] = useState<PerfilEmpresa>(empresa.perfil);
  const [moneda, setMoneda] = useState(empresa.moneda);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titulo.current?.focus();
  }, [empresa.id]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      const guardada = await modificarEmpresa(empresa.id, {
        nombre: nombre.trim(),
        perfil,
        moneda: moneda.trim().toUpperCase(),
      });
      setAviso('Datos de la empresa guardados');
      onGuardada(guardada);
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="panel" aria-labelledby="titulo-detalle-empresa">
      <div className="encabezado-panel">
        <h2 id="titulo-detalle-empresa" tabIndex={-1} ref={titulo}>
          {empresa.nombre}
        </h2>
        <button type="button" className="boton boton-secundario" onClick={onCerrar}>
          Cerrar
        </button>
      </div>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      <form className="formulario" onSubmit={guardar}>
        <label>
          Nombre de la empresa
          <input
            required
            maxLength={200}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </label>
        <label>
          Perfil de la empresa
          <select value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilEmpresa)}>
            <option value="GRANDE">Grande (más de 30 personas)</option>
            <option value="PYME">Pyme</option>
          </select>
        </label>
        <label>
          Moneda
          <input
            required
            maxLength={3}
            pattern="[A-Za-z]{3}"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
          />
        </label>
        {aviso && (
          <p className="mensaje-ok" role="status">
            {aviso}
          </p>
        )}
        <button className="boton" type="submit">
          Guardar datos
        </button>
      </form>

      <TiposDeAnticipo empresaId={empresa.id} moneda={empresa.moneda} editable />
    </section>
  );
}
