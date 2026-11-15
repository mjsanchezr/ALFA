import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { listarTipos } from '../../empresas/api';
import { crearSolicitud } from '../api';
import { useSesion } from '../../empresas/useSesion';
import { etiquetaCausal, normalizarMonto } from '../formato';
import '../../empresas/empresas.css';
import '../solicitudes.css';

/** En el MVP solo se solicita el anticipo de prestaciones; los demás llegan en entregas siguientes. */
const TIPOS_DEL_MVP = new Set(['PRESTACIONES']);

/** Planilla digital de solicitud (UC-01.1 pasos 1 y 2, RF-SOL-01). */
export function NuevaSolicitud() {
  const usuario = useSesion();
  const navegar = useNavigate();
  const [tipos, setTipos] = useState<TipoDeAnticipo[]>([]);
  const [tipoId, setTipoId] = useState('');
  const [causal, setCausal] = useState('');
  const [monto, setMonto] = useState('');
  const [error, setError] = useState<{ codigo?: string; mensaje: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const empresaId = usuario?.empresaId;
  useEffect(() => {
    if (!empresaId) return;
    listarTipos(empresaId)
      .then((t) => {
        const disponibles = t.filter((x) => x.activo);
        setTipos(disponibles);
        const primero = disponibles.find((x) => TIPOS_DEL_MVP.has(x.codigo));
        if (primero) setTipoId(primero.id);
      })
      .catch(() => setError({ mensaje: 'No se pudieron cargar los tipos de anticipo' }));
  }, [empresaId]);

  if (usuario?.rol !== 'EMPLEADO') {
    return (
      <section className="modulo">
        <h1>Nueva solicitud</h1>
        <p>
          Solo un empleado puede registrar solicitudes.{' '}
          {!usuario && <Link to="/ingresar">Inicia sesión</Link>}
        </p>
      </section>
    );
  }

  const tipo = tipos.find((t) => t.id === tipoId);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const montoApi = normalizarMonto(monto);
    if (!montoApi) {
      setError({ mensaje: 'Escribe un monto mayor que cero, por ejemplo 1.500,00' });
      return;
    }
    setGuardando(true);
    try {
      const s = await crearSolicitud({ tipoId, causal, montoSolicitado: montoApi });
      navegar(`/solicitudes/${s.id}`, { state: { vistaPrevia: s } });
    } catch (err) {
      setError(
        err instanceof ErrorDeApi
          ? { codigo: err.codigo, mensaje: err.message }
          : { mensaje: 'No se pudo conectar con ALFA' },
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="modulo">
      <span className="etiqueta">CU-01</span>
      <h1>Nueva solicitud de anticipo</h1>
      <p>
        Completa la planilla. Al guardar verás tu saldo disponible y el monto que se puede aprobar;
        después adjuntas el presupuesto y la envías.
      </p>

      <form className="formulario" onSubmit={guardar}>
        <label>
          Tipo de anticipo
          <select
            value={tipoId}
            onChange={(e) => {
              setTipoId(e.target.value);
              setCausal('');
            }}
            required
          >
            {tipos.map((t) => (
              <option key={t.id} value={t.id} disabled={!TIPOS_DEL_MVP.has(t.codigo)}>
                {t.nombre}
                {TIPOS_DEL_MVP.has(t.codigo) ? '' : ' (próximamente)'}
              </option>
            ))}
          </select>
        </label>

        <label>
          Causal
          <select value={causal} onChange={(e) => setCausal(e.target.value)} required>
            <option value="" disabled>
              Elige la causal
            </option>
            {tipo?.causalesPermitidas.map((c) => (
              <option key={c} value={c}>
                {etiquetaCausal(c)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Monto solicitado (Bs.)
          <input
            inputMode="decimal"
            placeholder="1.500,00"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            required
          />
        </label>

        {error && (
          <p className="mensaje-error" role="alert">
            {error.mensaje}{' '}
            {error.codigo === 'CONSENTIMIENTO_REQUERIDO' && (
              <Link to="/consentimiento">Aceptar la política de datos</Link>
            )}
          </p>
        )}

        <div className="acciones">
          <button className="boton" type="submit" disabled={guardando || !tipoId}>
            {guardando ? 'Guardando…' : 'Guardar y continuar'}
          </button>
          <Link className="boton boton-secundario" to="/solicitudes">
            Volver
          </Link>
        </div>
      </form>
    </section>
  );
}
