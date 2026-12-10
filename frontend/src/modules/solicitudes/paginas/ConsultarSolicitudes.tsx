/**
 * Pantalla «Consultar solicitudes»: la lista de la empresa con totales por estado y por tipo,
 * filtros, tiempos de respuesta y exportación a Excel. Para RRHH, Tesorería y Finanzas.
 *
 * Diagramas: árbol de React (18), nodo ConsultarSolicitudes (segundo Sprint).
 */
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
  exportarSolicitudes,
  guardarArchivo,
  listarSolicitudes,
  obtenerTotales,
  type FiltrosSolicitudes,
  type TotalesSolicitudes,
} from '../api';
import { useLatido } from '../../../shared/hooks/useLatido';
import { useSesion } from '../../empresas/useSesion';
import { ListaSolicitudes } from './ListaSolicitudes';
import { etiquetaEstado, formatoHoras, formatoMonto } from '../formato';
import '../../empresas/empresas.css';
import '../consultas.css';
import '../solicitudes.css';

/**
 * Roles que pueden usar esta consulta: RRHH, Tesorería y Finanzas.
 */
const ROLES_CONSULTA = ['ADMIN_RRHH', 'TESORERIA', 'FINANZAS'] as const;
/**
 * Cantidad de solicitudes que se piden por página en la lista: 20.
 */
const TAMANO_PAGINA = 20;

/**
 * Nombre visible de cada tipo de anticipo en la tabla de totales por tipo.
 */
const ETIQUETA_TIPO: Record<CodigoTipoAnticipo, string> = {
  PRESTACIONES: 'Prestaciones sociales',
  JORNADA_EXTENDIDA: 'Reembolso por jornada extendida',
  VIATICOS: 'Viáticos',
};

/**
 * Filtros de la consulta (estado, tipo, empleado y fechas), sin los datos de paginación.
 */
type Filtros = Omit<FiltrosSolicitudes, 'pagina' | 'tamanoPagina'>;

/**
 * Devuelve el mensaje de error de la API o, si el error es de otro origen, uno genérico.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:228 (exportar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo consultar las solicitudes';

/**
 * Quita los filtros vacíos para no enviarlos a la API.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:188 (consultar)
 */
const limpiar = (f: Filtros): Filtros =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Filtros;

/**
 * Historia «Consultar solicitudes» (Brief v1.1): la lista de solicitudes de la empresa con sus
 * totales por estado y por tipo, filtrables por estado, tipo, empleado y fechas. Lo que antes era
 * el dashboard de reportes ahora es esta consulta de la épica de solicitudes.
 */
// ============================================================================
// [HU 2 SPRINT 2: CONSULTAR SOLICITUDES - INTERFAZ FRONTEND]
// Ruta `/consultas`:
// - El rol `FINANZAS` salta aquí directamente tras el Login (`Ingresar.tsx` -> `App.tsx` -> `navegacion.ts`).
// - El rol `ADMIN_RRHH` llega aquí desde la opción "Consultar solicitudes" del menú lateral (`Layout.tsx`).
// Operaciones del flujo básico en esta pantalla:
// 1. Al cargar o pulsar "Consultar", el `useEffect` ejecuta en paralelo `listarSolicitudes` y `obtenerTotales`
//    -> SALTAN A: `frontend/src/modules/solicitudes/api.ts`.
// 2. Al pulsar "Exportar a Excel (CSV)", la función `exportar()` llama a `exportarSolicitudes(filtros)`
//    -> SALTA A: `frontend/src/modules/solicitudes/api.ts`.
// ============================================================================
// Pantalla: «Consultar solicitudes» / «Tiempos de respuesta». En producción: /consultas (declarada
//   en frontend/src/App.tsx:102).
//   Menú: «Consultar solicitudes» (RRHH, Finanzas).
//   Historias que se ven aquí: Consultar solicitudes, Consultar empleado, Consultar empresa.
// Acciones: lo que hace y el recorrido que sigue
//   al abrir o actualizar: [SOL-11.01] «Listar las solicitudes», GET /api/solicitudes
//     Después: SOL-11.02 frontend/src/modules/solicitudes/api.ts:53 (listarSolicitudes)
//   al abrir o actualizar: [SOL-13.01] «Ver los totales con filtros», GET /api/solicitudes/totales
//     Después: SOL-13.02 frontend/src/modules/solicitudes/api.ts:352 (obtenerTotales)
//   al abrir o actualizar: [EMP-03.01] «Listar los empleados», GET /api/empleados
//     Después: EMP-03.02 frontend/src/modules/empleados/api.ts:48 (listarEmpleados)
//   al abrir o actualizar: [EMR-04.01] «Listar los tipos de anticipo de la empresa», GET /api/empresas/:id/tipos-anticipo
//     Después: EMR-04.02 frontend/src/modules/empresas/api.ts:103 (listarTipos)
//   exportar(), línea 228: SOL-14.01 «Exportar la consulta a Excel», GET /api/solicitudes/exportar
//   [INICIO HU] Aquí empieza la historia Consultar solicitudes (HU 2 del segundo Sprint, Gestión de
//     solicitudes). Sus tramos: SOL-11 Listar las solicitudes; SOL-12 Ver el detalle de la
//     solicitud; SOL-13 Ver los totales con filtros; SOL-14 Exportar la consulta a Excel.
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > ConsultarSolicitudes (componente
//   del segundo Sprint: el árbol publicado es anterior).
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
  const [exportando, setExportando] = useState(false);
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
    // [HU 2 SPRINT 2 - PASO 1 FRONTEND] Pide en paralelo la lista paginada y los totales + tiempos de respuesta:
    // SALTA A: `frontend/src/modules/solicitudes/api.ts` -> `listarSolicitudes` y `obtenerTotales`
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
          tiempos: t?.tiempos ?? null,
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

  /**
   * Aplica los filtros escritos en el formulario, sin los vacíos, y vuelve a la primera página.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
   *   Después: frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:75 (limpiar)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > ConsultarSolicitudes.
   */
  function consultar(e: FormEvent) {
    e.preventDefault();
    setPagina(1);
    setFiltros(limpiar(borrador));
  }

  /**
   * Borra todos los filtros y vuelve a la primera página.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > ConsultarSolicitudes.
   */
  function limpiarFiltros() {
    setBorrador({});
    setPagina(1);
    setFiltros({});
  }

  /**
   * Guarda en el borrador de filtros el valor de un campo del formulario; un valor vacío quita ese
   * filtro.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > ConsultarSolicitudes.
   */
  const cambiar = (campo: keyof Filtros, valor: string) =>
    setBorrador((b) => ({ ...b, [campo]: valor || undefined }));

  /**
   * La lista filtrada completa, como CSV para Excel (queda en la auditoría).
   *
   * Secuencia: [SOL-14.01] recorrido «Exportar la consulta a Excel» (GET
   *   /api/solicitudes/exportar), paso 1 de 26.
   *   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
   *   Antes:   frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113 (ConsultarSolicitudes), donde está el botón o el formulario
   *   Después: SOL-14.02 frontend/src/modules/solicitudes/api.ts:306 (exportarSolicitudes)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > ConsultarSolicitudes.
   */
  async function exportar() {
    setExportando(true);
    setError(null);
    try {
      // [HU 2 SPRINT 2 - EXPORTAR A EXCEL] SALTA A: `frontend/src/modules/solicitudes/api.ts` -> `exportarSolicitudes`
      const { blob, nombre } = await exportarSolicitudes(filtros);
      guardarArchivo(blob, nombre);
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setExportando(false);
    }
  }

  const tiempos = totales?.tiempos;
  const porcentaje48h =
    tiempos && tiempos.decididas > 0
      ? Math.round((tiempos.decididasEn48h / tiempos.decididas) * 100)
      : null;

  const total = totales?.porEstado.reduce((n, f) => n + f.cantidad, 0) ?? 0;
  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / lista.tamanoPagina)) : 1;

  return (
    <section className="modulo dashboard">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">Gestión de solicitudes</span>
          <h1>Consultar solicitudes</h1>
        </div>
        <div className="acciones-encabezado">
          {totales && (
            <p className="dashboard-total">
              Total: {total} {total === 1 ? 'solicitud' : 'solicitudes'}
            </p>
          )}
          <button
            type="button"
            className="boton boton-secundario"
            disabled={exportando || !lista}
            onClick={() => void exportar()}
          >
            {exportando ? 'Exportando…' : 'Exportar a Excel (CSV)'}
          </button>
        </div>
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

      {tiempos && (
        <section className="indicadores" aria-labelledby="titulo-indicadores">
          <h2 id="titulo-indicadores">Tiempos de respuesta</h2>
          <dl className="cifras">
            <div className="cifra">
              <dt>Respuesta de RRHH</dt>
              <dd>{formatoHoras(tiempos.respuestaHoras)}</dd>
              <p className="cifra-nota">del envío a la decisión</p>
            </div>
            <div className="cifra">
              <dt>Hasta el pago</dt>
              <dd>{formatoHoras(tiempos.totalHoras)}</dd>
              <p className="cifra-nota">del envío al pago registrado</p>
            </div>
            <div className="cifra">
              <dt>Atendidas en menos de 48 h</dt>
              <dd>{porcentaje48h === null ? '—' : `${porcentaje48h} %`}</dd>
              <p className="cifra-nota">
                {tiempos.decididasEn48h} de {tiempos.decididas} decididas
              </p>
            </div>
            <div className={`cifra${tiempos.pendientesMasDe48h > 0 ? ' cifra-alerta' : ''}`}>
              <dt>Pendientes con más de 48 h</dt>
              <dd>{tiempos.pendientesMasDe48h}</dd>
              <p className="cifra-nota">de {tiempos.pendientes} en revisión</p>
            </div>
          </dl>
          <p className="indicadores-contexto">
            Antes de ALFA, el trámite en papel y por correo tardaba más de dos semanas.
          </p>
        </section>
      )}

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
