/**
 * Tarjetas de saldo de anticipo por tipo (RF-EML-03 y RF-EML-04). La usan `MiInformacion` (el
 * propio empleado) y `GestionEmpleados` (RRHH, al abrir un empleado). Consulta `GET /empleados/:id/saldos`.
 *
 * Diagramas: árbol de React (18), nodo SaldoEmpleado.
 */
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

/** Respuesta de la API (o su error) junto con el empleado al que corresponde. */
interface Resultado {
  /** Para qué empleado es la respuesta: mientras no coincida con el pedido, se está cargando. */
  empleadoId: string;
  saldos?: SaldoDisponible[];
  tipos?: TipoDeAnticipo[];
  error?: string;
}

/**
 * Mensaje para mostrar: el de la API si lo hay; si no, se asume un fallo de conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51 (SaldoEmpleado)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Saldo del empleado por tipo de anticipo (RF-EML-03, RF-EML-04): garantía, tope, pagado,
 * comprometido y disponible, con la fecha del cálculo. Lo usan el propio empleado y RRHH.
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMP-05.01] «Ver el saldo disponible del empleado», GET /api/empleados/:id/saldos
 *     Después: EMP-05.02 frontend/src/modules/empleados/api.ts:119 (obtenerSaldos)
 *   al abrir o actualizar: [EMR-04.01] «Listar los tipos de anticipo de la empresa», GET /api/empresas/:id/tipos-anticipo
 *     Después: EMR-04.02 frontend/src/modules/empresas/api.ts:103 (listarTipos)
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:80 (PanelSaldo)
 *   Antes:   frontend/src/modules/empleados/paginas/MiInformacion.tsx:47 (MiInformacion)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > GestionEmpleados >
 *   PanelSaldo > SaldoEmpleado («componente»).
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
  // Se guarda el `empleadoId` junto al resultado: mientras no coincida con el pedido, se está cargando.
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // `latido` hace que el efecto se repita periódicamente y el saldo no quede desactualizado.
  const latido = useLatido();

  // Pide a la vez los saldos y los tipos de anticipo (para mostrar el nombre de cada uno).
  // `activo` descarta respuestas viejas si el componente se desmonta o cambia el empleado.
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

  // Todavía no llega la respuesta de este empleado.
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
  // Sin saldos: la empresa no tiene activo el anticipo de prestaciones sociales.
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
      {/* Un bloque por tipo de anticipo. Los montos vienen como texto de la API y se formatean sin perder céntimos. */}
      {saldos.map((s) => {
        // Si no se pudo cargar el nombre del tipo, se usa uno genérico.
        const nombre =
          resultado.tipos?.find((t) => t.id === s.tipoId)?.nombre ?? 'Anticipo de prestaciones';
        // Id para que `aria-labelledby` ligue la sección con su título.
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
              {/* Lo que realmente se puede pedir hoy: tope (75 % de la garantía, LOTTT Art. 144) menos lo pagado y lo comprometido. */}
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
