import { useEffect, useState, type FormEvent } from 'react';
import type { TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import { configurarTipos, listarTipos, type TipoConfig } from '../../api/empresas';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Tipos de anticipo de una empresa (RF-EMR-02). RRHH los consulta; el administrador de la
 * plataforma, además, los configura (Brief v1.1: RRHH solo consulta su empresa).
 */
export function TiposDeAnticipo({
  empresaId,
  moneda,
  editable,
}: {
  empresaId: string;
  moneda: string;
  editable: boolean;
}) {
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
    listarTipos(empresaId)
      .then(mostrarTipos)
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
    <>
      <h2 className="bloque">Tipos de anticipo</h2>
      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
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

      {!editable && (
        <p className="nota-consulta">
          Los tipos de anticipo los configura el administrador de la plataforma.
        </p>
      )}

      {editable && (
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
              Tope por reembolso ({moneda})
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
      )}
    </>
  );
}
