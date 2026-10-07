import { useEffect, useState, type FormEvent } from 'react';
import type { Empresa, TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { UsuariosEmpresa } from './UsuariosEmpresa';
import { configurarTipos, listarTipos, obtenerEmpresa, type TipoConfig } from '../../api/empresas';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/** Empresa del Administrador de RRHH y sus tipos de anticipo (RF-EMR-02). */
export function MiEmpresa({ empresaId, usuarioId }: { empresaId: string; usuarioId: string }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [tipos, setTipos] = useState<TipoDeAnticipo[]>([]);
  const [jornadaActiva, setJornadaActiva] = useState(false);
  const [topeJornada, setTopeJornada] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function mostrarTipos(lista: TipoDeAnticipo[]) {
    setTipos(lista);
    const jornada = lista.find((t) => t.codigo === 'JORNADA_EXTENDIDA');
    setJornadaActiva(!!jornada?.activo);
    setTopeJornada(jornada?.topeMonto ?? '');
  }

  useEffect(() => {
    Promise.all([obtenerEmpresa(empresaId), listarTipos(empresaId)])
      .then(([e, t]) => {
        setEmpresa(e);
        mostrarTipos(t);
      })
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [empresaId]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    // Se reenvían los tipos activos (salvo jornada extendida, que se decide en el formulario).
    const config: TipoConfig[] = tipos
      .filter((t) => t.activo && t.codigo !== 'JORNADA_EXTENDIDA')
      .map((t) => ({
        codigo: t.codigo,
        activo: true,
        ...(t.codigo === 'PRESTACIONES'
          ? {}
          : { topeMonto: t.topeMonto, soportesRequeridos: t.soportesRequeridos }),
      }));
    if (jornadaActiva) {
      config.push({ codigo: 'JORNADA_EXTENDIDA', activo: true, topeMonto: topeJornada });
    }
    try {
      mostrarTipos(await configurarTipos(empresaId, config));
      setAviso('Configuración guardada');
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">CU-02</span>
      <h1>{empresa?.nombre ?? 'Mi empresa'}</h1>
      {empresa && (
        <dl className="ficha">
          <dt>RIF</dt>
          <dd>{empresa.rif}</dd>
          <dt>Perfil</dt>
          <dd>{empresa.perfil === 'GRANDE' ? 'Grande' : 'Pyme'}</dd>
          <dt>Moneda</dt>
          <dd>{empresa.moneda}</dd>
        </dl>
      )}

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}

      <h2 className="bloque">Tipos de anticipo</h2>
      <div className="tabla-contenedor">
        <table className="tabla tabla-apilable">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Tope</th>
              <th>Soportes requeridos</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {tipos.map((t) => (
              <tr key={t.id}>
                <td data-etiqueta="Tipo">{t.nombre}</td>
                <td data-etiqueta="Tope">
                  {t.topePorcentaje ? `${t.topePorcentaje}% de la garantía` : (t.topeMonto ?? '—')}
                </td>
                <td data-etiqueta="Soportes requeridos">{t.soportesRequeridos.join(', ')}</td>
                <td data-etiqueta="Estado">{t.activo ? 'Activo' : 'Inactivo'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form className="formulario bloque" onSubmit={guardar}>
        <label>
          <span>
            <input
              type="checkbox"
              checked={jornadaActiva}
              onChange={(e) => setJornadaActiva(e.target.checked)}
            />{' '}
            Ofrecer reembolso por jornada extendida
          </span>
        </label>
        {jornadaActiva && (
          <label>
            Tope por reembolso ({empresa?.moneda ?? 'VES'})
            <input
              required
              inputMode="decimal"
              placeholder="150.00"
              pattern="\d+\.\d{2}"
              value={topeJornada}
              onChange={(e) => setTopeJornada(e.target.value)}
            />
          </label>
        )}
        {aviso && (
          <p className="mensaje-ok" role="status">
            {aviso}
          </p>
        )}
        <button className="boton" type="submit">
          Guardar configuración
        </button>
      </form>
      {empresa && (
        <UsuariosEmpresa
          empresaId={empresaId}
          perfil={empresa.perfil}
          usuarioActualId={usuarioId}
        />
      )}
    </section>
  );
}
