import { useEffect, useState } from 'react';
import type { Empleado } from '@alfa/shared';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { obtenerEmpleado } from '../api';
import { formatoFecha, formatoMonto } from '../../solicitudes/formato';
import { EstadoEmpleado } from './EstadoEmpleado';
import { SaldoEmpleado } from './SaldoEmpleado';
import '../../empresas/empresas.css';
import '../../solicitudes/solicitudes.css';
import '../empleados.css';
import { useLatido } from '../../../shared/hooks/useLatido';

interface Resultado {
  /** Para qué empleado es la respuesta: mientras no coincida con el pedido, se está cargando. */
  empleadoId: string;
  empleado?: Empleado;
  error?: string;
}

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/** Lo que ve un empleado de CU-03: sus propios datos y su saldo (RF-EML-04). */
export function MiInformacion({ empleadoId }: { empleadoId: string | null }) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const latido = useLatido();

  useEffect(() => {
    if (!empleadoId) return;
    let activo = true;
    obtenerEmpleado(empleadoId)
      .then((empleado) => {
        if (activo) setResultado({ empleadoId, empleado });
      })
      .catch((err: unknown) => {
        if (activo) setResultado({ empleadoId, error: mensajeDe(err) });
      });
    return () => {
      activo = false;
    };
  }, [empleadoId, latido]);

  const encabezado = (
    <>
      <span className="etiqueta">CU-03</span>
      <h1>Mi información</h1>
    </>
  );

  if (!empleadoId) {
    return (
      <section className="modulo">
        {encabezado}
        <p>Tu cuenta no está vinculada a un empleado. Pide a RRHH que la revise.</p>
      </section>
    );
  }
  if (resultado?.empleadoId !== empleadoId) {
    return (
      <section className="modulo" aria-busy="true">
        {encabezado}
        <p role="status" className="estado-carga">
          Cargando tus datos…
        </p>
      </section>
    );
  }
  const { empleado, error } = resultado;
  if (error || !empleado) {
    return (
      <section className="modulo">
        {encabezado}
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      </section>
    );
  }

  return (
    <section className="modulo">
      {encabezado}
      <dl className="ficha">
        <dt>Cédula</dt>
        <dd>{empleado.cedula}</dd>
        <dt>Nombre</dt>
        <dd>{empleado.nombre}</dd>
        <dt>Área</dt>
        <dd>{empleado.area}</dd>
        <dt>Cargo</dt>
        <dd>{empleado.cargo}</dd>
        <dt>Salario integral</dt>
        <dd className="monto">{formatoMonto(empleado.salarioIntegral)}</dd>
        <dt>Fecha de ingreso</dt>
        <dd>{formatoFecha(empleado.fechaIngreso)}</dd>
        <dt>Estado</dt>
        <dd>
          <EstadoEmpleado activo={empleado.activo} />
        </dd>
      </dl>

      <h2 className="bloque">Mi saldo de anticipo</h2>
      <SaldoEmpleado empleadoId={empleado.id} empresaId={empleado.empresaId} propio />
    </section>
  );
}
