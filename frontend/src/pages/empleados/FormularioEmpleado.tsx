import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
} from 'react';
import type { Empleado } from '@alfa/shared';
import {
  modificarEmpleado,
  registrarEmpleado,
  type EmpleadoCambios,
  type EmpleadoNuevo,
} from '../../api/empleados';
import { formatoMonto, hoy } from '../solicitudes/formato';
import {
  erroresDelServidor,
  FECHA_INGRESO_MINIMA,
  validarEmpleado,
  type CampoEmpleado,
  type ErroresEmpleado,
  type ValoresEmpleado,
} from './validacion';
import '../empresas/empresas.css';
import './empleados.css';

const VACIO: ValoresEmpleado = {
  cedula: '',
  nombre: '',
  area: '',
  cargo: '',
  salarioIntegral: '',
  fechaIngreso: '',
};

/** El salario se muestra como lo escribiría una persona ("1.500,50"), no como lo manda la API. */
const valoresDe = (e: Empleado): ValoresEmpleado => ({
  cedula: e.cedula,
  nombre: e.nombre,
  area: e.area,
  cargo: e.cargo,
  salarioIntegral: formatoMonto(e.salarioIntegral, '').trim(),
  fechaIngreso: e.fechaIngreso,
});

/** Solo lo que cambió: la API recalcula el saldo únicamente si cambia el salario o el ingreso. */
function cambiosDe(empleado: Empleado, datos: EmpleadoNuevo): EmpleadoCambios {
  const cambios: EmpleadoCambios = {};
  if (datos.nombre !== empleado.nombre) cambios.nombre = datos.nombre;
  if (datos.area !== empleado.area) cambios.area = datos.area;
  if (datos.cargo !== empleado.cargo) cambios.cargo = datos.cargo;
  if (datos.salarioIntegral !== empleado.salarioIntegral) {
    cambios.salarioIntegral = datos.salarioIntegral;
  }
  if (datos.fechaIngreso !== empleado.fechaIngreso) cambios.fechaIngreso = datos.fechaIngreso;
  return cambios;
}

/**
 * Alta y edición de un empleado (UC-03.1). En la edición la cédula se muestra pero no se puede
 * cambiar. Valida en el navegador con los mismos criterios de la API y muestra junto a cada campo
 * lo que la API rechace (cédula repetida, 400 por campo).
 */
export function FormularioEmpleado({
  empleado,
  onGuardado,
  onCancelar,
}: {
  /** Sin él, el formulario registra a un empleado nuevo. */
  empleado?: Empleado;
  /** `recalculado`: el cambio tocó el salario o el ingreso, así que la API recalculó el saldo. */
  onGuardado: (guardado: Empleado, recalculado: boolean) => void;
  onCancelar: () => void;
}) {
  const editando = empleado !== undefined;
  const id = useId();
  const [valores, setValores] = useState<ValoresEmpleado>(empleado ? valoresDe(empleado) : VACIO);
  const [errores, setErrores] = useState<ErroresEmpleado>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [sinCambios, setSinCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const entradas = useRef<Partial<Record<CampoEmpleado, HTMLInputElement | null>>>({});

  // Al abrir el formulario, el foco va al primer dato que se puede escribir.
  useEffect(() => {
    entradas.current[editando ? 'nombre' : 'cedula']?.focus();
  }, [editando]);

  const enfocarPrimerError = (con: ErroresEmpleado) => {
    const orden: CampoEmpleado[] = [
      'cedula',
      'nombre',
      'area',
      'cargo',
      'salarioIntegral',
      'fechaIngreso',
    ];
    const primero = orden.find((c) => con[c]);
    if (primero) entradas.current[primero]?.focus();
  };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setGeneral(null);
    setSinCambios(false);
    const { errores: encontrados, datos } = validarEmpleado(valores, { cedulaEditable: !editando });
    setErrores(encontrados);
    if (!datos) {
      enfocarPrimerError(encontrados);
      return;
    }

    const cambios = empleado ? cambiosDe(empleado, datos) : null;
    if (empleado && cambios && Object.keys(cambios).length === 0) {
      setSinCambios(true);
      return;
    }

    setGuardando(true);
    try {
      const guardado =
        empleado && cambios
          ? await modificarEmpleado(empleado.id, cambios)
          : await registrarEmpleado(datos);
      const recalculado = !!cambios && ('salarioIntegral' in cambios || 'fechaIngreso' in cambios);
      onGuardado(guardado, recalculado);
    } catch (err) {
      const { campos, general: mensaje } = erroresDelServidor(err);
      setErrores(campos);
      setGeneral(mensaje);
      enfocarPrimerError(campos);
    } finally {
      setGuardando(false);
    }
  }

  const campo = (
    nombre: CampoEmpleado,
    etiqueta: string,
    ayuda?: string,
    atributos: InputHTMLAttributes<HTMLInputElement> = {},
  ) => {
    const idCampo = `${id}-${nombre}`;
    const error = errores[nombre];
    const descripcion =
      [ayuda ? `${idCampo}-ayuda` : null, error ? `${idCampo}-error` : null]
        .filter(Boolean)
        .join(' ') || undefined;
    return (
      <div className="campo">
        <label htmlFor={idCampo}>{etiqueta}</label>
        <input
          id={idCampo}
          ref={(el) => {
            entradas.current[nombre] = el;
          }}
          value={valores[nombre]}
          onChange={(ev) => {
            const texto = ev.target.value;
            setValores((v) => ({ ...v, [nombre]: texto }));
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={descripcion}
          required
          {...atributos}
        />
        {ayuda && (
          <p id={`${idCampo}-ayuda`} className="campo-ayuda">
            {ayuda}
          </p>
        )}
        {error && (
          <p id={`${idCampo}-error`} className="error-campo">
            {error}
          </p>
        )}
      </div>
    );
  };

  const hayErrores = Object.keys(errores).length > 0;

  return (
    <section className="panel" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>{editando ? 'Editar empleado' : 'Registrar empleado'}</h2>
      <form className="formulario formulario-empleado" onSubmit={enviar} noValidate>
        {campo(
          'cedula',
          'Cédula',
          editando
            ? 'La cédula identifica al empleado y no se puede cambiar.'
            : 'V o E, un guion y de 6 a 9 dígitos. Ejemplo: V-12345678.',
          { readOnly: editando, autoComplete: 'off', placeholder: 'V-12345678' },
        )}
        {campo('nombre', 'Nombre completo', undefined, { autoComplete: 'off' })}
        {campo('area', 'Área', undefined, { autoComplete: 'off', placeholder: 'Finanzas' })}
        {campo('cargo', 'Cargo', undefined, { autoComplete: 'off', placeholder: 'Analista' })}
        {campo(
          'salarioIntegral',
          'Salario integral mensual (Bs.)',
          'Con hasta dos decimales. Ejemplo: 1.500,00.',
          { inputMode: 'decimal', autoComplete: 'off', placeholder: '1.500,00' },
        )}
        {campo('fechaIngreso', 'Fecha de ingreso', undefined, {
          type: 'date',
          min: FECHA_INGRESO_MINIMA,
          max: hoy(),
        })}

        {(hayErrores || general) && (
          <div className="mensaje-error" role="alert">
            {hayErrores && <p>Revisa los datos marcados en el formulario.</p>}
            {general && <p>{general}</p>}
          </div>
        )}
        {sinCambios && (
          <p className="aviso" role="status">
            No hiciste ningún cambio.
          </p>
        )}

        <div className="acciones">
          <button className="boton" type="submit" disabled={guardando}>
            {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar empleado'}
          </button>
          <button type="button" className="boton boton-secundario" onClick={onCancelar}>
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}
