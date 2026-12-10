/**
 * Pantalla "Mi información" del rol EMPLEADO (CU-03): sus datos personales y laborales de solo
 * lectura y su saldo de anticipo. La muestra `Empleados.tsx` cuando el rol es EMPLEADO.
 *
 * Diagramas: árbol de React (18), nodo MiInformacion.
 */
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

/** Respuesta de la API (o su error) junto con el empleado al que corresponde. */
interface Resultado {
  /** Para qué empleado es la respuesta: mientras no coincida con el pedido, se está cargando. */
  empleadoId: string;
  empleado?: Empleado;
  error?: string;
}

/**
 * Mensaje para mostrar: el de la API si lo hay; si no, se asume un fallo de conexión.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/MiInformacion.tsx:47 (MiInformacion)
 */
const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

/**
 * Lo que ve un empleado de CU-03: sus propios datos y su saldo (RF-EML-04).
 *
 * Acciones: lo que hace y el recorrido que sigue
 *   al abrir o actualizar: [EMP-04.01] «Ver los datos de un empleado», GET /api/empleados/:id
 *     Después: EMP-04.02 frontend/src/modules/empleados/api.ts:69 (obtenerEmpleado)
 * Secuencia: lo dibuja
 *   Antes:   frontend/src/modules/empleados/paginas/Empleados.tsx:25 (Empleados)
 * Diagramas: árbol de React (18), App > RutaProtegida > Layout > Empleados > MiInformacion
 *   («componente»).
 */
export function MiInformacion({ empleadoId }: { empleadoId: string | null }) {
  // Se guarda el `empleadoId` junto al resultado para saber si la respuesta aún es la vigente;
  // así no hace falta un estado "cargando" aparte (se está cargando mientras no coincidan).
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // `latido` cambia cada cierto tiempo (o al volver a la pestaña): al estar en las dependencias
  // del efecto, los datos se vuelven a pedir y la pantalla se mantiene al día.
  const latido = useLatido();

  // Pide la ficha del empleado cuando cambia el id o late. `activo` evita guardar la respuesta
  // de una petición vieja si el componente se desmontó o el id cambió mientras llegaba.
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

  // Título compartido por todos los estados de la pantalla (sin vínculo, cargando, error, listo).
  const encabezado = (
    <>
      <span className="etiqueta">CU-03</span>
      <h1>Mi información</h1>
    </>
  );

  // Una cuenta EMPLEADO sin empleado asociado no tiene nada que mostrar.
  if (!empleadoId) {
    return (
      <section className="modulo">
        {encabezado}
        <p>Tu cuenta no está vinculada a un empleado. Pide a RRHH que la revise.</p>
      </section>
    );
  }
  // Aún no llega la respuesta de este empleado: `aria-busy` y `role="status"` avisan a los lectores de pantalla.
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
  // `role="alert"` hace que el lector de pantalla anuncie el error de inmediato.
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
