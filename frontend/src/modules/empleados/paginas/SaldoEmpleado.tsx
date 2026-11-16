import { useEffect, useState } from 'react';
import type { SaldoDisponible, TipoDeAnticipo } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { listarTipos } from '../../empresas/api';
import { obtenerSaldos } from '../api';
import { formatoFecha, formatoMonto } from '../../solicitudes/formato';
import '../../empresas/empresas.css';
import '../../solicitudes/solicitudes.css';
import '../empleados.css';
import { useLatido } from '../../../shared/hooks/useLatido';

interface Resultado {
  /** Para qué empleado es la respuesta: mientras no coincida con el pedido, se está cargando. */
  empleadoId: string;
  saldos?: SaldoDisponible[];
  tipos?: TipoDeAnticipo[];
  error?: string;
}

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Saldo del empleado por tipo de anticipo (RF-EML-03, RF-EML-04): garantía, tope, pagado,
 * comprometido y disponible, con la fecha del cálculo. Lo usan el propio empleado y RRHH.
 */
export function SaldoEmpleado({
  empleadoId,
  empresaId,
  propio = false,
}: {
  empleadoId: string;
  empresaId: string;
  /** Cambia el texto del estado vacío: "tu empresa" en lugar de "la empresa". */
  propio?: boolean;
}) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const latido = useLatido();

  useEffect(() => {
    let activo = true;
    Promise.all([
      obtenerSaldos(empleadoId),
      // Los nombres de los tipos solo adornan el saldo: si no llegan, se muestra igual.
      listarTipos(empresaId).catch(() => undefined),
    ])
      .then(([saldos, tipos]) => {
        if (activo) setResultado({ empleadoId, saldos, tipos });
      })
      .catch((err: unknown) => {
        if (activo) setResultado({ empleadoId, error: mensajeDe(err) });
      });
    return () => {
      activo = false;
    };
  }, [empleadoId, empresaId, latido]);

  if (resultado?.empleadoId !== empleadoId) {
    return (
      <p role="status" className="estado-carga">
        Cargando saldo…
      </p>
    );
  }
  if (resultado.error) {
    return (
      <p className="mensaje-error" role="alert">
        {resultado.error}
      </p>
    );
  }
  const saldos = resultado.saldos ?? [];
  if (saldos.length === 0) {
    return (
      <p>
        {propio
          ? 'Todavía no tienes saldo de anticipo: tu empresa no tiene activo el anticipo de prestaciones sociales.'
          : 'Este empleado no tiene saldo de anticipo: la empresa no tiene activo el anticipo de prestaciones sociales.'}
      </p>
    );
  }

  return (
    <div className="saldos">
      {saldos.map((s) => {
        const nombre =
          resultado.tipos?.find((t) => t.id === s.tipoId)?.nombre ?? 'Anticipo de prestaciones';
        const titulo = `saldo-${s.tipoId}`;
        return (
          <section key={s.tipoId} className="saldo-tipo" aria-labelledby={titulo}>
            <h3 id={titulo}>{nombre}</h3>
            <dl className="cifras">
              <div className="cifra">
                <dt>Garantía acumulada</dt>
                <dd className="monto">{formatoMonto(s.garantiaAcumulada)}</dd>
              </div>
              <div className="cifra">
                <dt>Tope del anticipo</dt>
                <dd className="monto">{formatoMonto(s.tope)}</dd>
              </div>
              <div className="cifra">
                <dt>Pagado</dt>
                <dd className="monto">{formatoMonto(s.montoAnticipado)}</dd>
              </div>
              <div className="cifra">
                <dt>Comprometido</dt>
                <dd className="monto">{formatoMonto(s.montoComprometido)}</dd>
              </div>
              <div className="cifra cifra-destacada">
                <dt>Disponible</dt>
                <dd className="monto">{formatoMonto(s.montoDisponible)}</dd>
              </div>
            </dl>
            <p className="nota">Calculado el {formatoFecha(s.fechaCalculo)}.</p>
          </section>
        );
      })}
    </div>
  );
}
