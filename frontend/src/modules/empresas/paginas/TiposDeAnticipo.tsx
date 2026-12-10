// Tabla de tipos de anticipo de una empresa, con edición opcional. La usan DetalleEmpresa (editable) y MiEmpresa (solo consulta).
// Diagramas: árbol de React (18), nodo TiposDeAnticipo.
import { useEffect, useState, type FormEvent } from 'react';
import type { TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { configurarTipos, listarTipos, type TipoConfig } from '../api';

/**
 * Texto para mostrar al usuario: el mensaje de la API o uno genérico si no hubo conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32 (TiposDeAnticipo)
 *   Antes:   frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:81 (guardar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Tipos de anticipo de una empresa (RF-EMR-02). RRHH los consulta; el administrador de la
 * plataforma, además, los configura (Brief v1.1: RRHH solo consulta su empresa).
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMR-04.01] «Listar los tipos de anticipo de la empresa», GET /api/empresas/:id/tipos-anticipo
 *     Después: EMR-04.02 frontend/src/modules/empresas/api.ts:103 (listarTipos)
 *   guardar(), línea 81: EMR-07.01 «Configurar los tipos de anticipo», PUT /api/empresas/:id/tipos-anticipo
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:32 (DetalleEmpresa)
 *   Antes:   frontend/src/modules/empresas/paginas/MiEmpresa.tsx:31 (MiEmpresa)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empresas > AdministrarEmpresas >
 *   DetalleEmpresa > TiposDeAnticipo («componente»).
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
  // Solo JORNADA_EXTENDIDA se edita en pantalla (activar y definir su tope); los demás tipos se conservan tal cual.
  const [jornadaActiva, setJornadaActiva] = useState(false);
  const [topeJornada, setTopeJornada] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  /**
   * Guarda la lista recibida y sincroniza el formulario de jornada extendida con lo que dice la API.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32 (TiposDeAnticipo)
   *   Antes:   frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:81 (guardar)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
   *   AdministrarEmpresas > DetalleEmpresa > TiposDeAnticipo.
   */
  function mostrarTipos(lista: TipoDeAnticipo[]) {
    setTipos(lista);
    const jornada = lista.find((t) => t.codigo === 'JORNADA_EXTENDIDA');
    setJornadaActiva(!!jornada?.activo);
    setTopeJornada(jornada?.topeMonto ?? '');
  }

  // Carga los tipos al abrir la pantalla o al cambiar de empresa.
  useEffect(() => {
    listarTipos(empresaId)
      .then(mostrarTipos)
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [empresaId]);

  // El tope de PRESTACIONES lo define la ley (porcentaje de la garantía), por eso no se reenvía monto ni soportes.
  // [HU 7 SPRINT 2: MODIFICAR EMPRESA - PASO 1B FRONTEND (TIPOS DE ANTICIPO)]
  // Al pulsar "Guardar configuración" -> SALTA A: `frontend/src/modules/empresas/api.ts` -> `configurarTipos(empresaId, config)`.
  // Secuencia: [EMR-07.01] recorrido «Configurar los tipos de anticipo» (PUT
  //   /api/empresas/:id/tipos-anticipo), paso 1 de 19.
  //   Historia Modificar empresa (Gestión de empresas, segundo Sprint).
  //   Antes:   frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32 (TiposDeAnticipo), donde está el botón o el formulario
  //   Después: EMR-07.02 frontend/src/modules/empresas/api.ts:115 (configurarTipos)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empresas >
  //   AdministrarEmpresas > DetalleEmpresa > TiposDeAnticipo.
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
        {/* data-etiqueta: en pantallas angostas la tabla se apila y CSS usa este texto como título de cada celda. */}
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

      {/* Quien solo consulta ve una nota; quien edita ve el formulario. */}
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
