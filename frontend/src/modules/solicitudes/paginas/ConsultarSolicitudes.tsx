import { useEffect, useState, type FormEvent } from 'react';
import {
  ESTADOS_SOLICITUD,
  type CodigoTipoAnticipo,
  type Empleado,
  type EstadoSolicitud,
  type Paginado,
  type SolicitudDeAnticipo,
  type TipoDeAnticipo,
} from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { listarEmpleados } from '../../empleados/api';
import { listarTipos } from '../../empresas/api';
import {
  listarSolicitudes,
  obtenerTotales,
  type FiltrosSolicitudes,
  type TotalesSolicitudes,
} from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { useSesion } from '../../empresas/useSesion';
import { ListaSolicitudes } from './ListaSolicitudes';
import { etiquetaEstado, formatoMonto } from '../formato';
import '../../empresas/empresas.css';
import '../../notificaciones/dashboard.css';
import '../solicitudes.css';

const ROLES_CONSULTA = ['ADMIN_RRHH', 'TESORERIA', 'FINANZAS'] as const;
const TAMANO_PAGINA = 20;

const ETIQUETA_TIPO: Record<CodigoTipoAnticipo, string> = {
  PRESTACIONES: 'Prestaciones sociales',
  JORNADA_EXTENDIDA: 'Reembolso por jornada extendida',
  VIATICOS: 'Viáticos',
};

type Filtros = Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'>;

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo consultar las solicitudes';

/** Quita los filtros vacíos para no enviarlos a la API. */
const limpiar = (f: Filtros): Filtros =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Filtros;

/**
 * Historia «Consultar solicitudes» (Brief v1.1): la lista de solicitudes de la empresa con sus
 * totales por estado y por tipo, filtrables por estado, tipo, empleado y fechas. Lo que antes era
 * el dashboard de reportes ahora es esta consulta de la épica de solicitudes.
 */
export function ConsultarSolicitudes() {
  const usuario = useSesion();
  const puede = !!usuario && (ROLES_CONSULTA as readonly string[]).includes(usuario.rol);
  const empresaId = usuario?.empresaId ?? null;
  const esRrhh = usuario?.rol === 'ADMIN_RRHH';

  const [borrador, setBorrador] = useState<Filtros>({});
  const [filtros, setFiltros] = useState<Filtros>({});
  const [pagina, setPagina] = useState(1);
  const [tipos, setTipos] = useState<TipoDeAnticipo[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [lista, setLista] = useState<Paginado<SolicitudDeAnticipo> | null>(null);
  const [totales, setTotales] = useState<TotalesSolicitudes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latido = useLatido();

  // Opciones de los filtros: tipos de la empresa y, para RRHH, sus empleados.
  useEffect(() => {
    if (!puede || !empresaId) return;
    listarTipos(empresaId)
      .then((t) => setTipos(Array.isArray(t) ? t : []))
      .catch(() => setTipos([]));
    if (esRrhh) {
      listarEmpleados({ tamanoPagina: 100, activo: true })
        .then((p) => setEmpleados(Array.isArray(p?.datos) ? p.datos : []))
        .catch(() => setEmpleados([]));
    }
  }, [puede, empresaId, esRrhh]);

  useEffect(() => {
    if (!puede) return;
    let vigente = true;
    Promise.all([
      listarSolicitudes({ ...filtros, pagina, tamanoPagina: TAMANO_PAGINA }),
      obtenerTotales(filtros),
    ])
      .then(([l, t]) => {
        if (!vigente) return;
        setLista({ ...l, datos: Array.isArray(l?.datos) ? l.datos : [] });
        setTotales({
          porEstado: Array.isArray(t?.porEstado) ? t.porEstado : [],
          porTipo: Array.isArray(t?.porTipo) ? t.porTipo : [],
        });
        setError(null);
      })
      .catch((err: unknown) => {
        if (vigente) setError(mensajeDe(err));
      });
    return () => {
      vigente = false;
    };
  }, [puede, filtros, pagina, latido]);

  if (!puede) {
    return (
      <section className="modulo">
        <span className="etiqueta">Gestión de solicitudes</span>
        <h1>Consultar solicitudes</h1>
        <p>Esta consulta es para RRHH, Tesorería y Finanzas.</p>
      </section>
    );
  }

  function consultar(e: FormEvent) {
    e.preventDefault();
    setPagina(1);
    setFiltros(limpiar(borrador));
  }

  function limpiarFiltros() {
    setBorrador({});
    setPagina(1);
    setFiltros({});
  }

  const cambiar = (campo: keyof Filtros, valor: string) =>
    setBorrador((b) => ({ ...b, [campo]: valor || undefined }));

  const total = totales?.porEstado.reduce((n, f) => n + f.cantidad, 0) ?? 0;
  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / lista.tamanoPagina)) : 1;

  return (
    <section className="modulo dashboard">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">Gestión de solicitudes</span>
          <h1>Consultar solicitudes</h1>
        </div>
        {totales && (
          <p className="dashboard-total">
            Total: {total} {total === 1 ? 'solicitud' : 'solicitudes'}
          </p>
        )}
      </div>

      <form className="filtros" role="search" aria-label="Filtrar solicitudes" onSubmit={consultar}>
        <label>
          Estado
          <select
            value={borrador.estado ?? ''}
            onChange={(e) => cambiar('estado', e.target.value as EstadoSolicitud)}
          >
            <option value="">Todos</option>
            {ESTADOS_SOLICITUD.map((estado) => (
              <option key={estado} value={estado}>
                {etiquetaEstado(estado)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo de anticipo
          <select value={borrador.tipoId ?? ''} onChange={(e) => cambiar('tipoId', e.target.value)}>
            <option value="">Todos</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        {esRrhh && (
          <label>
            Empleado
            <select
              value={borrador.empleadoId ?? ''}
              onChange={(e) => cambiar('empleadoId', e.target.value)}
            >
              <option value="">Todos</option>
              {empleados.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Desde
          <input
            type="date"
            value={borrador.desde ?? ''}
            onChange={(e) => cambiar('desde', e.target.value)}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={borrador.hasta ?? ''}
            onChange={(e) => cambiar('hasta', e.target.value)}
          />
        </label>
        <div className="acciones">
          <button className="boton" type="submit">
            Consultar
          </button>
          <button type="button" className="boton boton-secundario" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </div>
      </form>

      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {!lista && !error && <p role="status">Consultando…</p>}

      {totales && (
        <div className="dashboard-bloques">
          <section className="dashboard-bloque">
            <h2 id="consulta-por-estado">Por estado</h2>
            <div className="tabla-contenedor">
              <table className="tabla dashboard-tabla" aria-labelledby="consulta-por-estado">
                <thead>
                  <tr>
                    <th scope="col">Estado</th>
                    <th scope="col" className="dashboard-numero">
                      Cantidad
                    </th>
                    <th scope="col" className="dashboard-numero">
                      Monto
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {totales.porEstado.length === 0 && (
                    <tr>
                      <td colSpan={3}>Sin solicitudes</td>
                    </tr>
                  )}
                  {totales.porEstado.map((f) => (
                    <tr key={f.estado}>
                      <th scope="row">
                        <span className={`estado estado-${f.estado}`}>
                          {etiquetaEstado(f.estado)}
                        </span>
                      </th>
                      <td className="dashboard-numero">{f.cantidad}</td>
                      <td className="dashboard-numero monto">{formatoMonto(f.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="dashboard-bloque">
            <h2 id="consulta-por-tipo">Por tipo</h2>
            <div className="tabla-contenedor">
              <table className="tabla dashboard-tabla" aria-labelledby="consulta-por-tipo">
                <thead>
                  <tr>
                    <th scope="col">Tipo</th>
                    <th scope="col" className="dashboard-numero">
                      Cantidad
                    </th>
                    <th scope="col" className="dashboard-numero">
                      Monto
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {totales.porTipo.length === 0 && (
                    <tr>
                      <td colSpan={3}>Sin solicitudes</td>
                    </tr>
                  )}
                  {totales.porTipo.map((f) => (
                    <tr key={f.codigo}>
                      <th scope="row">{ETIQUETA_TIPO[f.codigo] ?? f.codigo}</th>
                      <td className="dashboard-numero">{f.cantidad}</td>
                      <td className="dashboard-numero monto">{formatoMonto(f.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {lista && (
        <>
          <h2 className="bloque">Solicitudes</h2>
          <ListaSolicitudes solicitudes={lista.datos} mostrarEmpleado />
          {totalPaginas > 1 && (
            <nav className="paginacion" aria-label="Páginas">
              <button
                type="button"
                className="boton boton-secundario"
                disabled={pagina <= 1}
                onClick={() => setPagina(pagina - 1)}
              >
                Anterior
              </button>
              <span>
                Página {pagina} de {totalPaginas}
              </span>
              <button
                type="button"
                className="boton boton-secundario"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina(pagina + 1)}
              >
                Siguiente
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
