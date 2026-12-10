/**
 * Detalle de una solicitud de anticipo (CU-01) y las acciones que le tocan a cada rol según el
 * estado: el empleado dueño edita, adjunta soportes, envía o cancela (enviar y descartar el
 * borrador piden confirmar antes); ADMIN_RRHH aprueba o rechaza lo que está EN_REVISION;
 * TESORERIA confirma el pago de lo que está en PAGO_INSTRUIDO. Los demás roles la ven solo en
 * lectura. Llama a los endpoints de `../api.ts`.
 *
 * Diagramas: árbol de React (18), nodos DetalleSolicitud, VolverASolicitudes, Recorrido (segundo
 *   Sprint), Bloque, Soportes, AccionesBorrador, DecisionRrhh, InstruccionPago.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import {
  CANALES_PAGO,
  SOPORTE_MAX_BYTES,
  type CanalPago,
  type SolicitudConVistaPrevia,
  type TipoSoporte,
  type Usuario,
} from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { ConfirmarAccion } from '../../../shared/componentes/ConfirmarAccion';
import { listarTipos } from '../../empresas/api';
import {
  adjuntarSoporte,
  cancelarSolicitud,
  confirmarPago,
  decidirSolicitud,
  descargarConstancia,
  descargarSoporte,
  guardarArchivo,
  editarSolicitud,
  enviarSolicitud,
  obtenerSolicitud,
  quitarSoporte,
  type DetalleSolicitud as Detalle,
  type Soporte,
} from '../api';
import { useSesion } from '../../empresas/useSesion';
import { EstadoSolicitud } from './ListaSolicitudes';
import {
  etiquetaCausal,
  formatoFecha,
  formatoHoras,
  formatoMonto,
  formatoTamano,
  hoy,
  normalizarMonto,
} from '../formato';
import '../../empresas/empresas.css';
import '../solicitudes.css';
import { useLatido } from '../../../shared/hooks/useLatido';

/** Lo que devuelve la API al crear o editar el borrador: el saldo y el monto ajustado al tope (75 %, LOTTT Art. 144). */
type VistaPrevia = Pick<SolicitudConVistaPrevia, 'saldo' | 'montoAjustado'>;

/** Nombre legible de cada tipo de soporte. */
const ETIQUETA_SOPORTE: Record<TipoSoporte, string> = {
  PLANILLA: 'Planilla de solicitud (generada por ALFA)',
  PRESUPUESTO: 'Presupuesto',
  FACTURA: 'Factura',
  RECIBO: 'Recibo',
};

/** Nombre legible del canal por el que se paga. */
const ETIQUETA_CANAL: Record<CanalPago, string> = {
  CONTABILIDAD: 'Contabilidad de la empresa',
  FIDEICOMISO: 'Fideicomiso',
};

/**
 * Mensaje para mostrar: el de la API si lo hay; si no, se asume un fallo de conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:121 (recargar)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:143 (ejecutar)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Detalle de una solicitud y las acciones que le tocan a cada actor en su estado actual.
 *
 * Pantalla: «Solicitud» / «Solicitud de anticipo». En producción: /solicitudes/:id (declarada en
 *   frontend/src/App.tsx:100).
 *   Historias que se ven aquí: Crear solicitud, Aprobar solicitud, Pagar solicitud, Consultar
 *     solicitudes, Consultar empresa.
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [SOL-06.01] «Descartar o cancelar la solicitud», POST /api/solicitudes/:id/cancelar
 *     Después: SOL-06.02 frontend/src/modules/solicitudes/api.ts:187 (cancelarSolicitud)
 *   recargar(), línea 121: SOL-12.01 «Ver el detalle de la solicitud», GET /api/solicitudes/:id
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud («pantalla ·
 *   /solicitudes/:id»).
 */
export function DetalleSolicitud() {
  const { id = '' } = useParams();
  const usuario = useSesion();
  const ubicacion = useLocation();
  // La solicitud cargada de la API (null mientras llega).
  const [solicitud, setSolicitud] = useState<Detalle | null>(null);
  // Al venir de crear la solicitud, la vista previa llega en el estado de la navegación; así se muestra
  // el saldo disponible sin pedirlo otra vez. Solo se usa mientras la solicitud es BORRADOR.
  const [vistaPrevia, setVistaPrevia] = useState<VistaPrevia | null>(
    (ubicacion.state as { vistaPrevia?: VistaPrevia } | null)?.vistaPrevia ?? null,
  );
  // Mensaje de error y de éxito de la última acción, y bandera que bloquea los botones mientras hay una acción en curso.
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Vuelve a pedir la solicitud. `useCallback` mantiene la misma función mientras no cambie el id,
  // para poder usarla como dependencia del efecto.
  // Secuencia: [SOL-12.01] recorrido «Ver el detalle de la solicitud» (GET /api/solicitudes/:id),
  //   paso 1 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud), donde está el botón o el formulario
  //   Después: SOL-12.02 frontend/src/modules/solicitudes/api.ts:76 (obtenerSolicitud)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud.
  const recargar = useCallback(() => {
    obtenerSolicitud(id)
      .then(setSolicitud)
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [id]);

  // Se actualiza sola: si RRHH aprueba o Tesorería paga, el cambio aparece sin recargar.
  const latido = useLatido();
  // Carga la solicitud al tener sesión y la repite con cada latido (o al cambiar el id).
  useEffect(() => {
    if (usuario) recargar();
  }, [usuario, recargar, latido]);

  /**
   * Ejecuta una acción, muestra el resultado y actualiza la solicitud.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
   *   Después: frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:121 (recargar)
   *   Después: frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:80 (mensajeDe)
   * Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud.
   */
  async function ejecutar(accion: () => Promise<Detalle | void>, exito?: string) {
    setError(null);
    setAviso(null);
    setOcupado(true);
    try {
      const r = await accion();
      if (r) setSolicitud(r);
      else recargar();
      if (exito) setAviso(exito);
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setOcupado(false);
    }
  }

  // Sin sesión no se puede ver la solicitud.
  if (!usuario) {
    return (
      <section className="modulo">
        <h1>Solicitud</h1>
        <p>
          <Link to="/ingresar">Inicia sesión</Link> para ver la solicitud.
        </p>
      </section>
    );
  }
  // Aún no llegó la solicitud (o la API devolvió un error, por ejemplo no existe o no es de tu empresa).
  if (!solicitud) {
    return (
      <section className="modulo">
        <VolverASolicitudes />
        <h1>Solicitud</h1>
        {error ? (
          <p className="mensaje-error" role="alert">
            {error}
          </p>
        ) : (
          <p>Cargando…</p>
        )}
      </section>
    );
  }

  // Dueño = el empleado que creó la solicitud. De esto depende casi todo lo que se puede hacer.
  const esDueno = usuario.rol === 'EMPLEADO' && usuario.empleadoId === solicitud.empleadoId;
  // El monto aprobable es menor que el solicitado: se ajustó al saldo disponible (RN-04).
  const ajustada =
    solicitud.montoAprobable !== null &&
    Number(solicitud.montoAprobable) < Number(solicitud.montoSolicitado);

  return (
    <section className="modulo">
      <VolverASolicitudes />
      <div className="encabezado-modulo">
        <div>
          <span className="etiqueta">CU-01</span>
          <h1>Solicitud de anticipo</h1>
        </div>
        <EstadoSolicitud estado={solicitud.estado} />
      </div>

      <dl className="ficha">
        {solicitud.empleado && (
          <>
            <dt>Empleado</dt>
            <dd>
              {solicitud.empleado.nombre} · {solicitud.empleado.cedula} · {solicitud.empleado.area}
            </dd>
          </>
        )}
        <dt>Causal</dt>
        <dd>{etiquetaCausal(solicitud.causal)}</dd>
        <dt>Creada</dt>
        <dd>{formatoFecha(solicitud.fechaCreacion)}</dd>
        <dt>Última actualización</dt>
        <dd>{formatoFecha(solicitud.fechaActualizacion)}</dd>
      </dl>

      <dl className="cifras">
        <div className="cifra">
          <dt>Monto solicitado</dt>
          <dd className="monto">{formatoMonto(solicitud.montoSolicitado)}</dd>
        </div>
        <div className="cifra">
          <dt>Monto aprobable</dt>
          <dd className="monto">{formatoMonto(solicitud.montoAprobable)}</dd>
        </div>
        {/* El saldo disponible solo se muestra mientras es borrador y se conoce la vista previa. */}
        {vistaPrevia && solicitud.estado === 'BORRADOR' && (
          <div className="cifra">
            <dt>Saldo disponible</dt>
            <dd className="monto">{formatoMonto(vistaPrevia.saldo.montoDisponible)}</dd>
          </div>
        )}
      </dl>

      <Recorrido solicitud={solicitud} />

      {/* Aviso de que el monto se ajustó (no se rechazó). */}
      {ajustada && (
        <p className="aviso">
          El monto solicitado supera tu saldo disponible: no se rechaza, se ajusta a{' '}
          <strong>{formatoMonto(solicitud.montoAprobable)}</strong> (RN-04).
        </p>
      )}
      {/* Si RRHH la rechazó, se muestra el motivo. */}
      {solicitud.motivoRechazo && (
        <p className="aviso" role="note">
          <strong>Motivo del rechazo:</strong> {solicitud.motivoRechazo}
        </p>
      )}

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

      {/* Solo el dueño en BORRADOR edita los soportes; descargan el dueño y RRHH. */}
      <Soportes
        solicitud={solicitud}
        puedeEditar={esDueno && solicitud.estado === 'BORRADOR'}
        puedeDescargar={esDueno || usuario.rol === 'ADMIN_RRHH'}
        ocupado={ocupado}
        ejecutar={ejecutar}
      />

      {/* BORRADOR: el dueño puede actualizar el monto, enviarla o descartarla. */}
      {esDueno && solicitud.estado === 'BORRADOR' && (
        <AccionesBorrador
          solicitud={solicitud}
          ocupado={ocupado}
          alEditar={(v) => setVistaPrevia(v)}
          ejecutar={ejecutar}
        />
      )}
      {/* EN_REVISION: el dueño todavía puede cancelarla mientras RRHH no decida. */}
      {esDueno && solicitud.estado === 'EN_REVISION' && (
        <Bloque titulo="Cancelar">
          <p>Mientras RRHH no decida, puedes cancelar la solicitud y liberar tu saldo.</p>
          <button
            type="button"
            className="boton boton-secundario"
            disabled={ocupado}
            onClick={() => ejecutar(() => cancelarSolicitud(solicitud.id), 'Solicitud cancelada')}
          >
            Cancelar solicitud
          </button>
        </Bloque>
      )}
      {/* EN_REVISION: RRHH aprueba (elige canal de pago) o rechaza (con motivo). */}
      {usuario.rol === 'ADMIN_RRHH' && solicitud.estado === 'EN_REVISION' && (
        <DecisionRrhh solicitud={solicitud} ocupado={ocupado} ejecutar={ejecutar} />
      )}

      {/* Una vez aprobada existe la instrucción de pago; Tesorería la confirma desde aquí. */}
      {solicitud.instruccionPago && (
        <InstruccionPago
          solicitud={solicitud}
          usuario={usuario}
          ocupado={ocupado}
          ejecutar={ejecutar}
        />
      )}
    </section>
  );
}

/**
 * Arriba del título, donde se busca primero, y no al final de una página larga.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud >
 *   VolverASolicitudes («componente»).
 */
function VolverASolicitudes() {
  return (
    <Link to="/solicitudes" className="volver">
      <ArrowLeft size={16} aria-hidden="true" />
      Volver a solicitudes
    </Link>
  );
}

/** Firma de `ejecutar`: corre la acción, controla `ocupado`/errores y refresca la solicitud. Se pasa a los bloques hijos. */
type Ejecutar = (accion: () => Promise<Detalle | void>, exito?: string) => Promise<void>;

/**
 * Horas entre dos fechas ISO; null si falta alguna.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:355 (Recorrido)
 */
const horasEntre = (desde?: string | null, hasta?: string | null) =>
  desde && hasta ? (new Date(hasta).getTime() - new Date(desde).getTime()) / 3_600_000 : null;

/**
 * Línea de tiempo de la solicitud: cada paso con su fecha y cuánto tardó. Es la trazabilidad
 * que el cliente pidió («que quede registro») contada en un vistazo.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 * Diagramas: árbol de React (18), App > DetalleSolicitud > Recorrido (componente del segundo
 *   Sprint: el árbol publicado es anterior).
 */
function Recorrido({ solicitud }: { solicitud: Detalle }) {
  const { estado } = solicitud;
  const aprobada = estado === 'PAGO_INSTRUIDO' || estado === 'PAGADA';
  const pasos: { titulo: string; fecha?: string | null; tardo?: number | null; nota?: string }[] = [
    { titulo: 'Creada por el trabajador', fecha: solicitud.fechaCreacion },
  ];
  if (estado === 'CANCELADA') {
    pasos.push(
      { titulo: 'Enviada a RRHH', fecha: solicitud.fechaEnvio },
      { titulo: 'Cancelada por el trabajador', fecha: solicitud.fechaActualizacion },
    );
  } else {
    pasos.push({
      titulo: 'Enviada a RRHH',
      fecha: solicitud.fechaEnvio,
      tardo: horasEntre(solicitud.fechaCreacion, solicitud.fechaEnvio),
    });
    pasos.push({
      titulo:
        estado === 'RECHAZADA' ? 'Rechazada' : aprobada ? 'Aprobada por RRHH' : 'Decisión de RRHH',
      fecha: solicitud.fechaDecision,
      tardo: horasEntre(solicitud.fechaEnvio, solicitud.fechaDecision),
      nota: estado === 'RECHAZADA' ? (solicitud.motivoRechazo ?? undefined) : undefined,
    });
    if (estado !== 'RECHAZADA') {
      pasos.push({
        titulo: 'Pago registrado por Tesorería',
        fecha: solicitud.fechaPago,
        tardo: horasEntre(solicitud.fechaDecision, solicitud.fechaPago),
      });
    }
  }
  return (
    <section className="recorrido" aria-label="Recorrido de la solicitud">
      <h2>Recorrido</h2>
      <ol className="recorrido-pasos">
        {pasos.map((p) => (
          <li key={p.titulo} className={p.fecha ? 'paso-hecho' : 'paso-pendiente'}>
            <span className="paso-titulo">{p.titulo}</span>
            <span className="paso-fecha">
              {p.fecha ? (
                <>
                  <time dateTime={p.fecha}>{formatoFecha(p.fecha)}</time>
                  {p.tardo !== null && p.tardo !== undefined && (
                    <span className="paso-tardo"> · en {formatoHoras(p.tardo)}</span>
                  )}
                </>
              ) : (
                'Pendiente'
              )}
            </span>
            {p.nota && <span className="paso-nota">{p.nota}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Sección con título (y `aria-label`) que agrupa cada parte del detalle.
 *
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446 (Soportes)
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud > Soportes >
 *   Bloque («componente»).
 */
function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="bloque" aria-label={titulo}>
      <h2>{titulo}</h2>
      {children}
    </section>
  );
}

/**
 * Lista de soportes con descargar y quitar; el formulario de adjuntar solo aparece si `puedeEditar`.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [SOL-04.01] «Quitar un soporte», DELETE /api/solicitudes/:id/soportes/:soporteId
 *     Después: SOL-04.02 frontend/src/modules/solicitudes/api.ts:139 (quitarSoporte)
 *   descargar(), línea 472: SOL-08.01 «Descargar un soporte», GET /api/solicitudes/:id/soportes/:soporteId
 *   subir(), línea 490: SOL-03.01 «Adjuntar un soporte», POST /api/solicitudes/:id/soportes
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud > Soportes
 *   («componente»).
 */
function Soportes({
  solicitud,
  puedeEditar,
  puedeDescargar,
  ocupado,
  ejecutar,
}: {
  solicitud: Detalle;
  puedeEditar: boolean;
  puedeDescargar: boolean;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  // Tipo de soporte elegido, archivo seleccionado y error de validación del archivo (antes de subir).
  const [tipo, setTipo] = useState<TipoSoporte>('PRESUPUESTO');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  // La descarga pasa por `descargarSoporte` (con el token) y se simula un clic en un enlace temporal.
  // Secuencia: [SOL-08.01] recorrido «Descargar un soporte» (GET
  //   /api/solicitudes/:id/soportes/:soporteId), paso 1 de 17.
  //   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446 (Soportes), donde está el botón o el formulario
  //   Después: SOL-08.02 frontend/src/modules/solicitudes/api.ts:150 (descargarSoporte)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   Soportes.
  async function descargar(s: Soporte) {
    const blob = await descargarSoporte(solicitud.id, s.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = s.nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Valida el tamaño en el navegador antes de subir; la API vuelve a validar tipo y tamaño.
  // Secuencia: [SOL-03.01] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
  //   paso 1 de 24.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446 (Soportes), donde está el botón o el formulario
  //   Después: SOL-03.02 frontend/src/modules/solicitudes/api.ts:122 (adjuntarSoporte)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   Soportes.
  function subir(e: FormEvent) {
    e.preventDefault();
    if (!archivo) return;
    if (archivo.size > SOPORTE_MAX_BYTES) {
      setErrorArchivo('El archivo supera 10 MB');
      return;
    }
    setErrorArchivo(null);
    void ejecutar(async () => {
      await adjuntarSoporte(solicitud.id, tipo, archivo);
      setArchivo(null);
    }, 'Soporte adjuntado');
  }

  return (
    <Bloque titulo="Soportes">
      {solicitud.soportes.length === 0 ? (
        <p>Todavía no hay soportes.</p>
      ) : (
        <ul className="lista-soportes">
          {solicitud.soportes.map((s) => (
            <li key={s.id}>
              <span>
                <strong>{ETIQUETA_SOPORTE[s.tipo]}</strong> · {s.nombreArchivo} ·{' '}
                {formatoTamano(s.tamanoBytes)}
              </span>
              {/* Descargar: dueño y RRHH. Quitar: solo el dueño en BORRADOR. */}
              <span className="acciones">
                {puedeDescargar && (
                  <button
                    type="button"
                    className="boton boton-secundario"
                    onClick={() => ejecutar(() => descargar(s))}
                  >
                    Descargar
                  </button>
                )}
                {puedeEditar && (
                  <button
                    type="button"
                    className="boton boton-secundario"
                    disabled={ocupado}
                    onClick={() =>
                      ejecutar(() => quitarSoporte(solicitud.id, s.id), 'Soporte quitado')
                    }
                  >
                    Quitar
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {puedeEditar && (
        <form className="formulario" onSubmit={subir}>
          <p>
            Adjunta el <strong>presupuesto</strong> que respalda la causal (PDF, JPG o PNG, máximo
            10 MB). La planilla la genera ALFA al enviar.
          </p>
          <label>
            Tipo de soporte
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoSoporte)}>
              <option value="PRESUPUESTO">Presupuesto</option>
              <option value="FACTURA">Factura</option>
              <option value="RECIBO">Recibo</option>
            </select>
          </label>
          <label>
            Archivo
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </label>
          {errorArchivo && (
            <p className="mensaje-error" role="alert">
              {errorArchivo}
            </p>
          )}
          <button className="boton" type="submit" disabled={ocupado || !archivo}>
            Adjuntar
          </button>
        </form>
      )}
    </Bloque>
  );
}

/**
 * Acciones del borrador del dueño: cambiar el monto, enviar a RRHH o descartar (cancelar).
 * Enviar y descartar piden confirmar antes; mientras tanto el resumen reemplaza al formulario,
 * que conserva el monto escrito por si hay que corregir.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMR-04.01] «Listar los tipos de anticipo de la empresa», GET /api/empresas/:id/tipos-anticipo
 *     Después: EMR-04.02 frontend/src/modules/empresas/api.ts:103 (listarTipos)
 *   guardar(), línea 636: SOL-02.01 «Cambiar el monto del borrador», PATCH /api/solicitudes/:id
 *   enviar(), línea 665: SOL-05.01 «Enviar la solicitud», POST /api/solicitudes/:id/enviar
 *   descartar(), línea 678: SOL-06.01 «Descartar o cancelar la solicitud», POST /api/solicitudes/:id/cancelar
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud >
 *   AccionesBorrador («componente»).
 */
function AccionesBorrador({
  solicitud,
  ocupado,
  alEditar,
  ejecutar,
}: {
  solicitud: Detalle;
  ocupado: boolean;
  alEditar: (v: VistaPrevia) => void;
  ejecutar: Ejecutar;
}) {
  // El monto se muestra con coma decimal, como lo escribiría una persona.
  const [monto, setMonto] = useState(solicitud.montoSolicitado.replace('.', ','));
  const [errorMonto, setErrorMonto] = useState<string | null>(null);
  // Acción que espera la confirmación del empleado: enviar a RRHH o descartar el borrador.
  const [porConfirmar, setPorConfirmar] = useState<'enviar' | 'descartar' | null>(null);
  // Nombre del tipo de anticipo para el resumen: la solicitud solo trae su id.
  const [nombreTipo, setNombreTipo] = useState<string | null>(null);
  // Referencias para devolver el foco al cerrar la confirmación sin hacer nada.
  const campoMonto = useRef<HTMLInputElement>(null);
  const botonDescartar = useRef<HTMLButtonElement>(null);

  // Busca el nombre del tipo entre los tipos de anticipo de la empresa. Si no se puede cargar,
  // el resumen muestra «—» en su lugar y el envío no se bloquea.
  useEffect(() => {
    listarTipos(solicitud.empresaId)
      .then((tipos) => setNombreTipo(tipos.find((t) => t.id === solicitud.tipoId)?.nombre ?? null))
      .catch(() => setNombreTipo(null));
  }, [solicitud.empresaId, solicitud.tipoId]);

  // Al editar el monto la API devuelve la vista previa recalculada; se avisa al padre (`alEditar`)
  // y se arma la solicitud actualizada conservando soportes e instrucción, que esa respuesta no trae.
  // Secuencia: [SOL-02.01] recorrido «Cambiar el monto del borrador» (PATCH /api/solicitudes/:id),
  //   paso 1 de 25.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador), donde está el botón o el formulario
  //   Después: SOL-02.02 frontend/src/modules/solicitudes/api.ts:103 (editarSolicitud)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   AccionesBorrador.
  function guardar(e: FormEvent) {
    e.preventDefault();
    const montoApi = normalizarMonto(monto);
    if (!montoApi) {
      setErrorMonto('Escribe un monto mayor que cero, por ejemplo 1.500,00');
      return;
    }
    setErrorMonto(null);
    void ejecutar(async () => {
      const r = await editarSolicitud(solicitud.id, { montoSolicitado: montoApi });
      alEditar(r);
      return {
        ...solicitud,
        ...r,
        soportes: solicitud.soportes,
        instruccionPago: solicitud.instruccionPago,
      };
    }, 'Monto actualizado');
  }

  // Desde el resumen, «Sí, enviar»: la pasa a RRHH. Si sale bien deja de ser borrador y este bloque
  // desaparece; si la API la rechaza (por ejemplo, falta un soporte) se vuelve a los botones con el error.
  // Secuencia: [SOL-05.01] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
  //   1 de 69.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador), donde está el botón o el formulario
  //   Después: SOL-05.02 frontend/src/modules/solicitudes/api.ts:172 (enviarSolicitud)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   AccionesBorrador.
  async function enviar() {
    await ejecutar(() => enviarSolicitud(solicitud.id), 'Solicitud enviada a RRHH');
    setPorConfirmar(null);
  }

  // Desde la confirmación, «Sí, descartar»: cancela el borrador.
  // Secuencia: [SOL-06.01] recorrido «Descartar o cancelar la solicitud» (POST
  //   /api/solicitudes/:id/cancelar), paso 1 de 40.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador), donde está el botón o el formulario
  //   Después: SOL-06.02 frontend/src/modules/solicitudes/api.ts:187 (cancelarSolicitud)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   AccionesBorrador.
  async function descartar() {
    await ejecutar(() => cancelarSolicitud(solicitud.id), 'Borrador cancelado');
    setPorConfirmar(null);
  }

  // «Corregir» o «No»: cierra la confirmación sin llamar a la API y devuelve el foco al monto (para
  // corregirlo) o al botón de descartar. `flushSync` muestra el formulario ya, para poder enfocarlo.
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597 (AccionesBorrador)
  // Diagramas: árbol de React (18), dentro de App > RutaProtegida > Layout > DetalleSolicitud >
  //   AccionesBorrador.
  function cerrarConfirmacion() {
    const accion = porConfirmar;
    flushSync(() => setPorConfirmar(null));
    if (accion === 'enviar') campoMonto.current?.focus();
    else botonDescartar.current?.focus();
  }

  // Soportes del resumen: tipo y nombre del archivo de cada uno, o «Ninguno».
  const soportesAdjuntos =
    solicitud.soportes.length === 0
      ? 'Ninguno'
      : solicitud.soportes.map((s) => `${ETIQUETA_SOPORTE[s.tipo]}: ${s.nombreArchivo}`).join('; ');

  if (porConfirmar === 'enviar') {
    return (
      <Bloque titulo="Enviar la solicitud">
        <ConfirmarAccion
          titulo="¿Enviar la solicitud a RRHH?"
          texto="Revisa los datos. Después de enviarla ya no podrás cambiar el monto ni los soportes."
          datos={[
            { etiqueta: 'Tipo de anticipo', valor: nombreTipo ?? '—' },
            { etiqueta: 'Causal', valor: etiquetaCausal(solicitud.causal) },
            { etiqueta: 'Monto solicitado', valor: formatoMonto(solicitud.montoSolicitado) },
            { etiqueta: 'Monto aprobable', valor: formatoMonto(solicitud.montoAprobable) },
            { etiqueta: 'Soportes adjuntos', valor: soportesAdjuntos },
          ]}
          textoConfirmar="Sí, enviar"
          textoCorregir="Corregir"
          ocupado={ocupado}
          textoOcupado="Enviando…"
          onConfirmar={() => void enviar()}
          onCorregir={cerrarConfirmacion}
        />
      </Bloque>
    );
  }
  if (porConfirmar === 'descartar') {
    return (
      <Bloque titulo="Enviar la solicitud">
        <ConfirmarAccion
          titulo="¿Descartar este borrador?"
          texto="La solicitud queda cancelada y no se envía a RRHH."
          textoConfirmar="Sí, descartar"
          textoCorregir="No"
          ocupado={ocupado}
          textoOcupado="Descartando…"
          onConfirmar={() => void descartar()}
          onCorregir={cerrarConfirmacion}
        />
      </Bloque>
    );
  }

  return (
    <Bloque titulo="Enviar la solicitud">
      <form className="formulario" onSubmit={guardar}>
        <label>
          Monto solicitado (Bs.)
          <input
            ref={campoMonto}
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
        </label>
        {errorMonto && (
          <p className="mensaje-error" role="alert">
            {errorMonto}
          </p>
        )}
        <div className="acciones">
          <button className="boton boton-secundario" type="submit" disabled={ocupado}>
            Actualizar monto
          </button>
        </div>
      </form>
      <p>
        Al enviar, ALFA verifica la causal, los soportes y tu saldo, y la pasa a RRHH para su
        revisión.
      </p>
      {/* Ninguno de los dos llama a la API todavía: primero se pide confirmar. */}
      <div className="acciones">
        <button
          type="button"
          className="boton"
          disabled={ocupado}
          onClick={() => setPorConfirmar('enviar')}
        >
          Enviar solicitud
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          ref={botonDescartar}
          disabled={ocupado}
          onClick={() => setPorConfirmar('descartar')}
        >
          Descartar borrador
        </button>
      </div>
    </Bloque>
  );
}

/**
 * Decisión de RRHH sobre una solicitud EN_REVISION: aprobar eligiendo el canal de pago o rechazar con motivo.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [SOL-07.01] «Aprobar o rechazar la solicitud», PATCH /api/solicitudes/:id/decision
 *     Después: SOL-07.02 frontend/src/modules/solicitudes/api.ts:204 (decidirSolicitud)
 *   [INICIO HU] Aquí empieza la historia Aprobar solicitud (HU 2 del primer Sprint, Gestión de
 *     solicitudes). Sus tramos: SOL-07 Aprobar o rechazar la solicitud; SOL-08 Descargar un
 *     soporte.
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud > DecisionRrhh
 *   («componente»).
 */
function DecisionRrhh({
  solicitud,
  ocupado,
  ejecutar,
}: {
  solicitud: Detalle;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  // Canal de pago elegido (por defecto contabilidad) y motivo escrito para el rechazo.
  const [canal, setCanal] = useState<CanalPago>('CONTABILIDAD');
  const [motivo, setMotivo] = useState('');

  return (
    <Bloque titulo="Decisión de RRHH">
      <p>Revisa la planilla y el presupuesto antes de decidir.</p>
      <form
        className="formulario"
        onSubmit={(e) => {
          e.preventDefault();
          void ejecutar(
            () => decidirSolicitud(solicitud.id, { decision: 'APROBAR', canalPago: canal }),
            'Solicitud aprobada: se emitió la instrucción de pago',
          );
        }}
      >
        <label>
          Canal de pago
          <select value={canal} onChange={(e) => setCanal(e.target.value as CanalPago)}>
            {CANALES_PAGO.map((c) => (
              <option key={c} value={c}>
                {ETIQUETA_CANAL[c]}
              </option>
            ))}
          </select>
        </label>
        <button className="boton" type="submit" disabled={ocupado}>
          Aprobar por {formatoMonto(solicitud.montoAprobable)}
        </button>
      </form>
      <form
        className="formulario bloque"
        onSubmit={(e) => {
          e.preventDefault();
          void ejecutar(
            () => decidirSolicitud(solicitud.id, { decision: 'RECHAZAR', motivo }),
            'Solicitud rechazada',
          );
        }}
      >
        <label>
          Motivo del rechazo (obligatorio)
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            minLength={5}
            required
          />
        </label>
        <button className="boton boton-secundario" type="submit" disabled={ocupado}>
          Rechazar
        </button>
      </form>
    </Bloque>
  );
}

/** Instrucción de pago de una solicitud aprobada. Tesorería, en PAGO_INSTRUIDO, registra el pago o una incidencia. */
// ============================================================================
// [HU 1 SPRINT 2: PAGAR SOLICITUD - INTERFAZ FRONTEND (Rol: TESORERIA)]
// Ruta `/solicitudes/:id` (llega al abrir una solicitud desde `Solicitudes.tsx`).
// Flujo básico:
// 1. Tesorería llena "Referencia del pago" y "Fecha del pago" y pulsa "Confirmar pago".
// 2. El `onSubmit` llama a `confirmarPago(solicitud.id, ...)` -> SALTA A: `frontend/src/modules/solicitudes/api.ts`.
// 3. Una vez en estado `PAGADA`, aparece el botón "Descargar constancia (PDF)" que llama a
//    `descargarConstancia(solicitud.id)` -> SALTA A: `frontend/src/modules/solicitudes/api.ts`.
// ============================================================================
// Acciones: lo que hace y el recorrido que sigue
//   al abrir o actualizar: [SOL-09.01] «Confirmar el pago», POST /api/solicitudes/:id/confirmacion-pago
//     Después: SOL-09.02 frontend/src/modules/solicitudes/api.ts:225 (confirmarPago)
//   al abrir o actualizar: [SOL-10.01] «Descargar la constancia del pago», GET /api/solicitudes/:id/constancia
//     Después: SOL-10.02 frontend/src/modules/solicitudes/api.ts:321 (descargarConstancia)
//   [INICIO HU] Aquí empieza la historia Pagar solicitud (HU 1 del segundo Sprint, Gestión de
//     solicitudes). Sus tramos: SOL-09 Confirmar el pago; SOL-10 Descargar la constancia del pago.
// Secuencia: lo dibuja
//   Antes:   frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97 (DetalleSolicitud)
// Diagramas: árbol de React (18), App > RutaProtegida > Layout > DetalleSolicitud > InstruccionPago
//   («componente»).
function InstruccionPago({
  solicitud,
  usuario,
  ocupado,
  ejecutar,
}: {
  solicitud: Detalle;
  usuario: Usuario;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  // Este componente solo se muestra cuando hay instrucción de pago, por eso se afirma que existe.
  const instruccion = solicitud.instruccionPago!;
  // Datos del pago (referencia y fecha, que por defecto es hoy en Caracas) o de la incidencia.
  const [referencia, setReferencia] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [incidencia, setIncidencia] = useState('');
  // Solo Tesorería, y solo mientras el pago está instruido (aún sin confirmar).
  const puedeConfirmar = usuario.rol === 'TESORERIA' && solicitud.estado === 'PAGO_INSTRUIDO';
  // La constancia la descargan el trabajador y las áreas de la empresa cuando el anticipo está pagado.
  const puedeConstancia = solicitud.estado === 'PAGADA' && usuario.rol !== 'ADMIN_PLATAFORMA';

  return (
    <Bloque titulo="Instrucción de pago">
      <dl className="ficha">
        <dt>Monto</dt>
        <dd className="monto">{formatoMonto(instruccion.monto)}</dd>
        <dt>Canal</dt>
        <dd>{ETIQUETA_CANAL[instruccion.canal]}</dd>
        <dt>Emitida</dt>
        <dd>{formatoFecha(instruccion.fechaEmision)}</dd>
        {/* Ya pagada: se muestran la referencia y la fecha del pago. */}
        {instruccion.referenciaPago && (
          <>
            <dt>Referencia</dt>
            <dd>{instruccion.referenciaPago}</dd>
            <dt>Fecha de pago</dt>
            <dd>{formatoFecha(instruccion.fechaConfirmacion)}</dd>
          </>
        )}
        {/* Si Tesorería no pudo pagar, queda registrada la incidencia. */}
        {instruccion.incidencia && (
          <>
            <dt>Incidencia</dt>
            <dd>{instruccion.incidencia}</dd>
          </>
        )}
      </dl>

      {puedeConstancia && (
        <p className="bloque">
          <button
            type="button"
            className="boton"
            disabled={ocupado}
            onClick={() =>
              // [HU 1 SPRINT 2 - CONSTANCIA PDF] SALTA A: `frontend/src/modules/solicitudes/api.ts` -> `descargarConstancia`
              void ejecutar(async () => {
                const { blob, nombre } = await descargarConstancia(solicitud.id);
                guardarArchivo(blob, nombre);
              }, 'Constancia descargada')
            }
          >
            Descargar constancia (PDF)
          </button>
          <span className="texto-secundario">
            {' '}
            El comprobante del anticipo para el trabajador y para la liquidación.
          </span>
        </p>
      )}

      {/* Dos formularios: confirmar el pago (referencia y fecha, no futura) o registrar una incidencia. */}
      {puedeConfirmar && (
        <>
          <form
            className="formulario bloque"
            onSubmit={(e) => {
              e.preventDefault();
              // [HU 1 SPRINT 2 - PASO 1 FRONTEND] Al enviar confirmación de pago:
              // SALTA A: `frontend/src/modules/solicitudes/api.ts` -> función `confirmarPago`
              void ejecutar(
                () =>
                  confirmarPago(solicitud.id, {
                    resultado: 'PAGADO',
                    referenciaPago: referencia,
                    fechaPago: fecha,
                  }),
                'Pago confirmado',
              );
            }}
          >
            <p>
              Registra el pago después de ejecutarlo por{' '}
              {ETIQUETA_CANAL[instruccion.canal].toLowerCase()}.
            </p>
            <label>
              Referencia del pago
              <input value={referencia} onChange={(e) => setReferencia(e.target.value)} required />
            </label>
            <label>
              Fecha del pago
              <input
                type="date"
                value={fecha}
                max={hoy()}
                onChange={(e) => setFecha(e.target.value)}
                required
              />
            </label>
            <button className="boton" type="submit" disabled={ocupado}>
              Confirmar pago
            </button>
          </form>
          <form
            className="formulario bloque"
            onSubmit={(e) => {
              e.preventDefault();
              void ejecutar(
                () => confirmarPago(solicitud.id, { resultado: 'INCIDENCIA', incidencia }),
                'Incidencia registrada',
              );
            }}
          >
            <label>
              ¿No se pudo pagar? Describe la incidencia
              <textarea
                value={incidencia}
                onChange={(e) => setIncidencia(e.target.value)}
                minLength={5}
                required
              />
            </label>
            <button className="boton boton-secundario" type="submit" disabled={ocupado}>
              Registrar incidencia
            </button>
          </form>
        </>
      )}
    </Bloque>
  );
}
