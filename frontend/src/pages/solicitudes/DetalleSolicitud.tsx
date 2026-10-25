import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  CANALES_PAGO,
  SOPORTE_MAX_BYTES,
  type CanalPago,
  type SolicitudConVistaPrevia,
  type TipoSoporte,
  type Usuario,
} from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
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
} from '../../api/solicitudes';
import { useSesion } from '../empresas/useSesion';
import { EstadoSolicitud } from './ListaSolicitudes';
import {
  etiquetaCausal,
  formatoFecha,
  formatoHoras,
  formatoMonto,
  formatoTamano,
  hoy,
  normalizarMonto,
} from './formato';
import '../empresas/empresas.css';
import './solicitudes.css';
import { useLatido } from '../../hooks/useLatido';

type VistaPrevia = Pick<SolicitudConVistaPrevia, 'saldo' | 'montoAjustado'>;

const ETIQUETA_SOPORTE: Record<TipoSoporte, string> = {
  PLANILLA: 'Planilla de solicitud (generada por ALFA)',
  PRESUPUESTO: 'Presupuesto',
  FACTURA: 'Factura',
  RECIBO: 'Recibo',
};

const ETIQUETA_CANAL: Record<CanalPago, string> = {
  CONTABILIDAD: 'Contabilidad de la empresa',
  FIDEICOMISO: 'Fideicomiso',
};

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/** Detalle de una solicitud y las acciones que le tocan a cada actor en su estado actual. */
export function DetalleSolicitud() {
  const { id = '' } = useParams();
  const usuario = useSesion();
  const ubicacion = useLocation();
  const [solicitud, setSolicitud] = useState<Detalle | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<VistaPrevia | null>(
    (ubicacion.state as { vistaPrevia?: VistaPrevia } | null)?.vistaPrevia ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const recargar = useCallback(() => {
    obtenerSolicitud(id)
      .then(setSolicitud)
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [id]);

  // Se actualiza sola: si RRHH aprueba o Tesorería paga, el cambio aparece sin recargar.
  const latido = useLatido();
  useEffect(() => {
    if (usuario) recargar();
  }, [usuario, recargar, latido]);

  /** Ejecuta una acción, muestra el resultado y actualiza la solicitud. */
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
  if (!solicitud) {
    return (
      <section className="modulo">
        <h1>Solicitud</h1>
        {error ? (
          <p className="mensaje-error" role="alert">
            {error}
          </p>
        ) : (
          <p>Cargando…</p>
        )}
        <Link to="/solicitudes">Volver a solicitudes</Link>
      </section>
    );
  }

  const esDueno = usuario.rol === 'EMPLEADO' && usuario.empleadoId === solicitud.empleadoId;
  const ajustada =
    solicitud.montoAprobable !== null &&
    Number(solicitud.montoAprobable) < Number(solicitud.montoSolicitado);

  return (
    <section className="modulo">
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
        {vistaPrevia && solicitud.estado === 'BORRADOR' && (
          <div className="cifra">
            <dt>Saldo disponible</dt>
            <dd className="monto">{formatoMonto(vistaPrevia.saldo.montoDisponible)}</dd>
          </div>
        )}
      </dl>

      <Recorrido solicitud={solicitud} />

      {ajustada && (
        <p className="aviso">
          El monto solicitado supera tu saldo disponible: no se rechaza, se ajusta a{' '}
          <strong>{formatoMonto(solicitud.montoAprobable)}</strong> (RN-04).
        </p>
      )}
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

      <Soportes
        solicitud={solicitud}
        puedeEditar={esDueno && solicitud.estado === 'BORRADOR'}
        puedeDescargar={esDueno || usuario.rol === 'ADMIN_RRHH'}
        ocupado={ocupado}
        ejecutar={ejecutar}
      />

      {esDueno && solicitud.estado === 'BORRADOR' && (
        <AccionesBorrador
          solicitud={solicitud}
          ocupado={ocupado}
          alEditar={(v) => setVistaPrevia(v)}
          ejecutar={ejecutar}
        />
      )}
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
      {usuario.rol === 'ADMIN_RRHH' && solicitud.estado === 'EN_REVISION' && (
        <DecisionRrhh solicitud={solicitud} ocupado={ocupado} ejecutar={ejecutar} />
      )}

      {solicitud.instruccionPago && (
        <InstruccionPago
          solicitud={solicitud}
          usuario={usuario}
          ocupado={ocupado}
          ejecutar={ejecutar}
        />
      )}

      <p className="bloque">
        <Link to="/solicitudes">← Volver a solicitudes</Link>
      </p>
    </section>
  );
}

type Ejecutar = (accion: () => Promise<Detalle | void>, exito?: string) => Promise<void>;

/** Horas entre dos fechas ISO; null si falta alguna. */
const horasEntre = (desde?: string | null, hasta?: string | null) =>
  desde && hasta ? (new Date(hasta).getTime() - new Date(desde).getTime()) / 3_600_000 : null;

/**
 * Línea de tiempo de la solicitud: cada paso con su fecha y cuánto tardó. Es la trazabilidad
 * que el cliente pidió («que quede registro») contada en un vistazo.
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

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="bloque" aria-label={titulo}>
      <h2>{titulo}</h2>
      {children}
    </section>
  );
}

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
  const [tipo, setTipo] = useState<TipoSoporte>('PRESUPUESTO');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  async function descargar(s: Soporte) {
    const blob = await descargarSoporte(solicitud.id, s.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = s.nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
  }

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
  const [monto, setMonto] = useState(solicitud.montoSolicitado.replace('.', ','));
  const [errorMonto, setErrorMonto] = useState<string | null>(null);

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

  return (
    <Bloque titulo="Enviar la solicitud">
      <form className="formulario" onSubmit={guardar}>
        <label>
          Monto solicitado (Bs.)
          <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} />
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
      <div className="acciones">
        <button
          type="button"
          className="boton"
          disabled={ocupado}
          onClick={() => ejecutar(() => enviarSolicitud(solicitud.id), 'Solicitud enviada a RRHH')}
        >
          Enviar solicitud
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          disabled={ocupado}
          onClick={() => ejecutar(() => cancelarSolicitud(solicitud.id), 'Borrador cancelado')}
        >
          Descartar borrador
        </button>
      </div>
    </Bloque>
  );
}

function DecisionRrhh({
  solicitud,
  ocupado,
  ejecutar,
}: {
  solicitud: Detalle;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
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
  const instruccion = solicitud.instruccionPago!;
  const [referencia, setReferencia] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [incidencia, setIncidencia] = useState('');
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
        {instruccion.referenciaPago && (
          <>
            <dt>Referencia</dt>
            <dd>{instruccion.referenciaPago}</dd>
            <dt>Fecha de pago</dt>
            <dd>{formatoFecha(instruccion.fechaConfirmacion)}</dd>
          </>
        )}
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

      {puedeConfirmar && (
        <>
          <form
            className="formulario bloque"
            onSubmit={(e) => {
              e.preventDefault();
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
