/**
 * Pantalla de gestión de empleados del rol ADMIN_RRHH (CU-03): tabla paginada con búsqueda, filtro
 * por estado y las acciones de registrar, editar, ver saldo y desactivar. La muestra `Empleados.tsx`.
 * Llama a `GET /empleados` y `DELETE /empleados/:id` (desactivar); el alta y la edición están en
 * `FormularioEmpleado.tsx`.
 *
 * Diagramas: árbol de React (18), nodos PanelSaldo, PanelDesactivar, GestionEmpleados.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Pencil, UserX, Wallet } from 'lucide-react';
import type { Empleado, Paginado } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { desactivarEmpleado, listarEmpleados } from '../api';
import { listarSolicitudes } from '../../solicitudes/api';
import { formatoFecha, formatoMonto } from '../../solicitudes/formato';
import { EstadoEmpleado } from './EstadoEmpleado';
import { FormularioEmpleado } from './FormularioEmpleado';
import { SaldoEmpleado } from './SaldoEmpleado';
import '../../empresas/empresas.css';
import '../../solicitudes/solicitudes.css';
import '../empleados.css';
import { useLatido } from '../../../shared/hooks/useLatido';

/** Filtro de estado de la tabla (cada valor es una pestaña). */
type Estado = 'ACTIVOS' | 'INACTIVOS' | 'TODOS';

/** Pestañas de estado; `activo` es lo que se envía a la API (sin valor trae todos). */
const ESTADOS: { clave: Estado; etiqueta: string; activo?: boolean }[] = [
  { clave: 'ACTIVOS', etiqueta: 'Activos', activo: true },
  { clave: 'INACTIVOS', etiqueta: 'Inactivos', activo: false },
  { clave: 'TODOS', etiqueta: 'Todos' },
];

/** Un solo panel a la vez sobre la tabla: formulario, saldo o la confirmación de desactivar. */
type Panel =
  | { tipo: 'alta' }
  | { tipo: 'edicion'; empleado: Empleado }
  | { tipo: 'saldo'; empleado: Empleado }
  | { tipo: 'desactivar'; empleado: Empleado };

/** Respuesta de la API (o su error) junto con la consulta a la que corresponde. */
interface Resultado {
  /** La consulta a la que responde: mientras no sea la vigente, se está cargando. */
  consulta: unknown;
  datos?: Paginado<Empleado>;
  error?: string;
}

/**
 * Mensaje para mostrar: el de la API si lo hay; si no, se asume un fallo de conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:325 (desactivar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Qué decir cuando la lista viene vacía: depende de si hay búsqueda y del estado elegido.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 */
function mensajeVacio(f: { buscar: string; area: string; estado: Estado }): string {
  if (f.buscar || f.area) return 'No hay empleados que coincidan con la búsqueda.';
  if (f.estado === 'INACTIVOS') return 'No hay empleados inactivos.';
  const quienes = f.estado === 'ACTIVOS' ? 'activos' : 'registrados';
  return `Todavía no hay empleados ${quienes}. Usa "Registrar empleado" para agregar al primero.`;
}

/**
 * Panel con el saldo de un empleado (RRHH). El foco va al título al abrirlo.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > GestionEmpleados >
 *   PanelSaldo («componente»).
 */
function PanelSaldo({ empleado, onCerrar }: { empleado: Empleado; onCerrar: () => void }) {
  // Referencia al título: se le da el foco al abrir el panel (`tabIndex={-1}` lo hace enfocable por código).
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus();
  }, []);
  return (
    <section className="panel" aria-labelledby="titulo-saldo">
      <div className="encabezado-panel">
        <h2 id="titulo-saldo" ref={titulo} tabIndex={-1}>
          Saldo de {empleado.nombre}
        </h2>
        <button type="button" className="boton boton-secundario" onClick={onCerrar}>
          Cerrar
        </button>
      </div>
      <SaldoEmpleado empleadoId={empleado.id} empresaId={empleado.empresaId} />
    </section>
  );
}

/**
 * Solicitudes del empleado que todavía están en curso (en revisión o con el pago instruido).
 * Historia «Eliminar empleado»: RRHH lo sabe antes de darlo de baja. Si no se puede consultar,
 * no se muestra nada y la confirmación sigue igual.
 */
// [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO PREVIO EN FRONTEND]
// Antes de confirmar la baja en `PanelDesactivar`, este hook consulta a CU-01 (`listarSolicitudes` en `modules/solicitudes/api.ts`)
// cuántas solicitudes tiene el trabajador en `EN_REVISION` o `PAGO_INSTRUIDO` para mostrar la advertencia a RRHH.
// Secuencia: [SOL-11.01] recorrido «Listar las solicitudes» (GET /api/solicitudes), paso 1 de 18.
//   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
//   Después: SOL-11.02 frontend/src/modules/solicitudes/api.ts:53 (listarSolicitudes)
function useSolicitudesEnCurso(empleadoId: string): number | null {
  const [enCurso, setEnCurso] = useState<number | null>(null);
  useEffect(() => {
    let vigente = true;
    Promise.all(
      (['EN_REVISION', 'PAGO_INSTRUIDO'] as const).map((estado) =>
        listarSolicitudes({ empleadoId, estado, tamanoPagina: 1 }),
      ),
    )
      .then((paginas) => {
        if (vigente) setEnCurso(paginas.reduce((n, p) => n + (Number(p.total) || 0), 0));
      })
      .catch(() => {
        if (vigente) setEnCurso(null);
      });
    return () => {
      vigente = false;
    };
  }, [empleadoId]);
  return enCurso;
}

/**
 * Confirmación antes de desactivar. El foco va a "Cancelar": lo seguro es no hacer nada.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > GestionEmpleados >
 *   PanelDesactivar («componente»).
 */
function PanelDesactivar({
  empleado,
  procesando,
  onConfirmar,
  onCancelar,
}: {
  empleado: Empleado;
  procesando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  // Referencia al botón Cancelar, que recibe el foco: la opción segura.
  const cancelar = useRef<HTMLButtonElement>(null);
  const enCurso = useSolicitudesEnCurso(empleado.id);
  useEffect(() => {
    cancelar.current?.focus();
  }, []);
  return (
    <section
      className="panel panel-confirmacion"
      role="alertdialog"
      aria-labelledby="titulo-desactivar"
      aria-describedby="texto-desactivar"
    >
      <h2 id="titulo-desactivar">¿Desactivar a {empleado.nombre}?</h2>
      <p id="texto-desactivar">
        Quedará como inactivo y ya no se podrá modificar. No se borra nada: se conservan sus
        solicitudes, su saldo y su historial.
      </p>
      {enCurso !== null && enCurso > 0 && (
        <p className="mensaje-advertencia" role="status">
          {enCurso === 1
            ? 'Tiene 1 solicitud en curso (en revisión o con el pago instruido).'
            : `Tiene ${enCurso} solicitudes en curso (en revisión o con el pago instruido).`}{' '}
          Seguirán su proceso aunque lo desactives: revísalas antes si hace falta.
        </p>
      )}
      <div className="acciones">
        <button type="button" className="boton" onClick={onConfirmar} disabled={procesando}>
          {procesando ? 'Desactivando…' : 'Sí, desactivar'}
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          ref={cancelar}
          onClick={onCancelar}
          disabled={procesando}
        >
          Cancelar
        </button>
      </div>
    </section>
  );
}

/**
 * Gestión de empleados para el Administrador de RRHH (UC-03.1, RF-EML-01): listado paginado con
 * búsqueda y filtros, alta, edición, saldo y desactivación con confirmación.
 */
// ============================================================================
// [HU 5 Y HU 6 SPRINT 2: MODIFICAR Y ELIMINAR EMPLEADO - INTERFAZ FRONTEND]
// Ruta `/empleados` (Rol: `ADMIN_RRHH`, llega desde `Empleados.tsx` tras elegir "Empleados" en el menú lateral):
// - [HU 5: Modificar empleado] Pulsar el botón Editar de una fila abre `<FormularioEmpleado empleado={...} />`
//   -> SALTA A: `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx`.
// - [HU 6: Eliminar empleado] Pulsar el botón Desactivar de una fila abre `<PanelDesactivar />` (arriba),
//   que verifica solicitudes en curso con `useSolicitudesEnCurso`, y al confirmar ejecuta `desactivar(empleado)` abajo
//   -> SALTA A: `frontend/src/modules/empleados/api.ts` (`desactivarEmpleado`).
// ============================================================================
// Acciones: lo que hace y el recorrido que sigue
//   al abrir o actualizar: [EMP-03.01] «Listar los empleados», GET /api/empleados
//     Después: EMP-03.02 frontend/src/modules/empleados/api.ts:48 (listarEmpleados)
//   desactivar(), línea 325: EMP-07.01 «Desactivar al empleado», DELETE /api/empleados/:id
//   [INICIO HU] Aquí empieza la historia Consultar empleado (HU 6 del primer Sprint, Gestión de
//     empleados). Sus tramos: EMP-03 Listar los empleados; EMP-04 Ver los datos de un empleado;
//     EMP-05 Ver el saldo disponible del empleado.
//   [INICIO HU] Aquí empieza la historia Eliminar empleado (HU 6 del segundo Sprint, Gestión de
//     empleados). Sus tramos: EMP-07 Desactivar al empleado.
// Secuencia: lo dibuja
//   Antes:   frontend/src/modules/empleados/paginas/Empleados.tsx:25 (Empleados)
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > GestionEmpleados
//   («componente»).
export function GestionEmpleados() {
  // Lo que hay escrito en los campos de búsqueda; se aplica al enviar el formulario.
  const [escrito, setEscrito] = useState({ buscar: '', area: '' });
  // Filtros ya aplicados a la tabla (el texto escrito pasa aquí al buscar). La página vuelve a 1 al cambiar cualquier filtro.
  const [filtros, setFiltros] = useState({
    buscar: '',
    area: '',
    estado: 'ACTIVOS' as Estado,
    pagina: 1,
  });
  // Contador que se incrementa para forzar una nueva consulta tras guardar o desactivar.
  const [recarga, setRecarga] = useState(0);
  // Identidad estable de la consulta: permite saber si la respuesta guardada corresponde a la consulta vigente.
  const consulta = useMemo(() => ({ ...filtros, recarga }), [filtros, recarga]);
  // Última respuesta recibida y a qué consulta responde.
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // `latido` repite la consulta cada cierto tiempo para que la lista se mantenga al día.
  const latido = useLatido();
  // Qué panel está abierto sobre la tabla (solo uno a la vez) o ninguno.
  const [panel, setPanel] = useState<Panel | null>(null);
  // Mientras se desactiva, se bloquean los botones del panel.
  const [procesando, setProcesando] = useState(false);
  // Mensaje de éxito y mensaje de error de las acciones (guardar, desactivar), no de la carga de la lista.
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  // Consulta la lista cuando cambian los filtros, la página, la recarga o el latido. `vigente` evita
  // aplicar la respuesta de una consulta vieja si ya cambió el filtro o se salió de la pantalla.
  useEffect(() => {
    let vigente = true;
    listarEmpleados({
      buscar: consulta.buscar,
      area: consulta.area,
      activo: ESTADOS.find((e) => e.clave === consulta.estado)?.activo,
      pagina: consulta.pagina,
    })
      .then((datos) => {
        if (vigente) setResultado({ consulta, datos });
      })
      .catch((err: unknown) => {
        if (vigente) setResultado({ consulta, error: mensajeDe(err) });
      });
    return () => {
      vigente = false;
    };
  }, [consulta, latido]);

  // Se está cargando mientras la respuesta guardada no sea de la consulta vigente.
  const cargando = resultado?.consulta !== consulta;
  const datos = resultado?.datos;
  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamanoPagina)) : 1;

  /**
   * Aplica lo escrito en los campos de búsqueda y vuelve a la primera página.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
   *   Después: frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empleados >
   *   GestionEmpleados.
   */
  function buscar(e: FormEvent) {
    e.preventDefault();
    setFiltros((f) => ({
      ...f,
      buscar: escrito.buscar.trim(),
      area: escrito.area.trim(),
      pagina: 1,
    }));
  }

  /**
   * Tras guardar (alta o edición): cierra el panel, avisa del resultado y recarga la lista.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empleados >
   *   GestionEmpleados.
   */
  function guardado(e: Empleado, recalculado: boolean, edicion: boolean) {
    setPanel(null);
    setErrorAccion(null);
    setAviso(
      edicion
        ? `Se guardaron los cambios de ${e.nombre}.${
            recalculado ? ' Su saldo se recalculó con el nuevo salario o fecha de ingreso.' : ''
          }`
        : `Empleado registrado: ${e.nombre}.`,
    );
    setRecarga((n) => n + 1);
  }

  /** `DELETE /empleados/:id`: desactiva (no borra) al empleado y actualiza la lista. */
  // [HU 6 SPRINT 2: ELIMINAR EMPLEADO - PASO 1 FRONTEND]
  // Tras confirmar "Sí, desactivar" en `PanelDesactivar` -> SALTA A: `frontend/src/modules/empleados/api.ts` -> `desactivarEmpleado`
  // Secuencia: [EMP-07.01] recorrido «Desactivar al empleado» (DELETE /api/empleados/:id), paso 1
  //   de 14.
  //   Historia Eliminar empleado (Gestión de empleados, segundo Sprint).
  //   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223 (GestionEmpleados), donde está el botón o el formulario
  //   Después: EMP-07.02 frontend/src/modules/empleados/api.ts:106 (desactivarEmpleado)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > Empleados >
  //   GestionEmpleados.
  async function desactivar(empleado: Empleado) {
    setProcesando(true);
    setErrorAccion(null);
    setAviso(null);
    try {
      await desactivarEmpleado(empleado.id);
      setAviso(`Empleado desactivado: ${empleado.nombre}. Su historial se conserva.`);
      // Si era el único de la última página, se vuelve a la anterior en vez de mostrar una vacía.
      if (datos && datos.datos.length === 1 && filtros.pagina > 1) {
        setFiltros((f) => ({ ...f, pagina: f.pagina - 1 }));
      } else {
        setRecarga((n) => n + 1);
      }
    } catch (err) {
      setErrorAccion(mensajeDe(err));
    } finally {
      setProcesando(false);
      setPanel(null);
    }
  }

  return (
    <section className="modulo">
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-03</span>
          <h1>Empleados</h1>
        </div>
        {/* Mientras el formulario de alta está abierto, el botón para abrirlo se oculta. */}
        {panel?.tipo !== 'alta' && (
          <button
            type="button"
            className="boton"
            onClick={() => {
              setAviso(null);
              setErrorAccion(null);
              setPanel({ tipo: 'alta' });
            }}
          >
            Registrar empleado
          </button>
        )}
      </div>

      {/* Errores y avisos de las acciones; `role` hace que el lector de pantalla los anuncie. */}
      {errorAccion && (
        <p className="mensaje-error" role="alert">
          {errorAccion}
        </p>
      )}
      {aviso && (
        <p className="mensaje-ok" role="status">
          {aviso}
        </p>
      )}

      {/* Un solo panel a la vez. `key` con el id fuerza a reiniciar el estado del panel al cambiar de empleado. */}
      {panel?.tipo === 'alta' && (
        <FormularioEmpleado
          onGuardado={(e, recalculado) => guardado(e, recalculado, false)}
          onCancelar={() => setPanel(null)}
        />
      )}
      {panel?.tipo === 'edicion' && (
        <FormularioEmpleado
          key={panel.empleado.id}
          empleado={panel.empleado}
          onGuardado={(e, recalculado) => guardado(e, recalculado, true)}
          onCancelar={() => setPanel(null)}
        />
      )}
      {panel?.tipo === 'saldo' && (
        <PanelSaldo
          key={panel.empleado.id}
          empleado={panel.empleado}
          onCerrar={() => setPanel(null)}
        />
      )}
      {panel?.tipo === 'desactivar' && (
        <PanelDesactivar
          key={panel.empleado.id}
          empleado={panel.empleado}
          procesando={procesando}
          onConfirmar={() => desactivar(panel.empleado)}
          onCancelar={() => setPanel(null)}
        />
      )}

      {/* Búsqueda por cédula, nombre o área: se aplica al enviar (botón o Enter), no en cada tecla. */}
      <form className="filtros" role="search" aria-label="Buscar empleados" onSubmit={buscar}>
        <label>
          Buscar por cédula o nombre
          <input
            type="search"
            value={escrito.buscar}
            onChange={(e) => setEscrito((v) => ({ ...v, buscar: e.target.value }))}
            placeholder="V-12345678 o Ana"
          />
        </label>
        <label>
          Área
          <input
            value={escrito.area}
            onChange={(e) => setEscrito((v) => ({ ...v, area: e.target.value }))}
            placeholder="Finanzas"
          />
        </label>
        <button type="submit" className="boton">
          Buscar
        </button>
      </form>

      {/* Filtro por estado; `aria-pressed` indica la pestaña activa. */}
      <ul className="pestanas" aria-label="Filtrar por estado">
        {ESTADOS.map((e) => (
          <li key={e.clave}>
            <button
              type="button"
              aria-pressed={filtros.estado === e.clave}
              onClick={() => setFiltros((f) => ({ ...f, estado: e.clave, pagina: 1 }))}
            >
              {e.etiqueta}
            </button>
          </li>
        ))}
      </ul>

      {resultado?.error && (
        <p className="mensaje-error" role="alert">
          {resultado.error}
        </p>
      )}
      {/* Solo se muestra "Cargando" la primera vez; después la tabla queda visible y `aria-busy` avisa de la recarga. */}
      {cargando && !datos && (
        <p role="status" className="estado-carga">
          Cargando empleados…
        </p>
      )}
      {datos && (
        <div aria-busy={cargando}>
          {datos.datos.length === 0 ? (
            <p>{mensajeVacio(filtros)}</p>
          ) : (
            <div className="tabla-contenedor">
              <table className="tabla tabla-empleados">
                {/* Título de la tabla visible solo para lectores de pantalla. */}
                <caption className="solo-lectores">
                  Empleados de la empresa ({datos.total} en total)
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Cédula</th>
                    <th scope="col">Nombre</th>
                    <th scope="col">Área</th>
                    <th scope="col">Cargo</th>
                    <th scope="col">Salario integral</th>
                    <th scope="col">Ingreso</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.datos.map((e) => (
                    <tr key={e.id}>
                      {/* `data-etiqueta` es el rótulo que el CSS muestra en cada celda cuando la tabla pasa a tarjetas en pantallas angostas. */}
                      <td data-etiqueta="Cédula">{e.cedula}</td>
                      <td data-etiqueta="Nombre">{e.nombre}</td>
                      <td data-etiqueta="Área">{e.area}</td>
                      <td data-etiqueta="Cargo">{e.cargo}</td>
                      <td data-etiqueta="Salario integral" className="monto">
                        {formatoMonto(e.salarioIntegral)}
                      </td>
                      <td data-etiqueta="Ingreso">{formatoFecha(e.fechaIngreso)}</td>
                      <td data-etiqueta="Estado">
                        <EstadoEmpleado activo={e.activo} />
                      </td>
                      <td className="acciones-fila">
                        <button
                          type="button"
                          className="boton boton-secundario"
                          aria-label={`Ver saldo de ${e.nombre}`}
                          title="Ver saldo"
                          onClick={() => setPanel({ tipo: 'saldo', empleado: e })}
                        >
                          <Wallet size={16} aria-hidden="true" />
                          <span className="texto-accion">Ver saldo</span>
                        </button>
                        {/* Un empleado inactivo no se puede editar ni desactivar de nuevo; solo consultar su saldo. */}
                        {e.activo && (
                          <>
                            <button
                              type="button"
                              className="boton boton-secundario"
                              aria-label={`Editar a ${e.nombre}`}
                              title="Editar"
                              onClick={() => {
                                setAviso(null);
                                setErrorAccion(null);
                                setPanel({ tipo: 'edicion', empleado: e });
                              }}
                            >
                              <Pencil size={16} aria-hidden="true" />
                              <span className="texto-accion">Editar</span>
                            </button>
                            <button
                              type="button"
                              className="boton boton-secundario"
                              aria-label={`Desactivar a ${e.nombre}`}
                              title="Desactivar"
                              onClick={() => {
                                setAviso(null);
                                setErrorAccion(null);
                                setPanel({ tipo: 'desactivar', empleado: e });
                              }}
                            >
                              <UserX size={16} aria-hidden="true" />
                              <span className="texto-accion">Desactivar</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* La paginación solo aparece si hay más de una página. */}
          {totalPaginas > 1 && (
            <nav className="paginacion" aria-label="Páginas">
              <button
                type="button"
                className="boton boton-secundario"
                disabled={filtros.pagina <= 1}
                onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina - 1 }))}
              >
                Anterior
              </button>
              <span>
                Página {filtros.pagina} de {totalPaginas}
              </span>
              <button
                type="button"
                className="boton boton-secundario"
                disabled={filtros.pagina >= totalPaginas}
                onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina + 1 }))}
              >
                Siguiente
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
