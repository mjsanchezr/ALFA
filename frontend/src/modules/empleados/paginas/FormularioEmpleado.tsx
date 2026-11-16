import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
} from 'react';
import { flushSync } from 'react-dom';
import type { Empleado } from '@alfa/shared';
import {
  modificarEmpleado,
  registrarEmpleado,
  type EmpleadoCambios,
  type EmpleadoNuevo,
} from '../api';
import { formatoFecha, formatoMonto, hoy } from '../../solicitudes/formato';
import {
  erroresDelServidor,
  FECHA_INGRESO_MINIMA,
  validarEmpleado,
  type CampoEmpleado,
  type ErroresEmpleado,
  type ValoresEmpleado,
} from '../validacion';
import '../../empresas/empresas.css';
import '../empleados.css';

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
 * Resumen del alta antes de guardar (historia Registrar empleado): nada se registra sin que RRHH
 * lo confirme. El foco va a "Sí, registrar" para confirmar con Enter.
 */
function ConfirmarRegistro({
  datos,
  guardando,
  onConfirmar,
  onCorregir,
  onCancelar,
}: {
  datos: EmpleadoNuevo;
  guardando: boolean;
  onConfirmar: () => void;
  onCorregir: () => void;
  onCancelar: () => void;
}) {
  const id = useId();
  const confirmar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    confirmar.current?.focus();
  }, []);
  return (
    <div role="alertdialog" aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-texto`}>
      <h3 id={`${id}-titulo`}>¿Registrar a {datos.nombre}?</h3>
      <p id={`${id}-texto`}>
        Revisa los datos. Al confirmar, ALFA calcula su tope y su saldo disponible con el salario y
        la fecha de ingreso.
      </p>
      <dl className="ficha">
        <dt>Cédula</dt>
        <dd>{datos.cedula}</dd>
        <dt>Nombre completo</dt>
        <dd>{datos.nombre}</dd>
        <dt>Área</dt>
        <dd>{datos.area}</dd>
        <dt>Cargo</dt>
        <dd>{datos.cargo}</dd>
        <dt>Salario integral mensual</dt>
        <dd>{formatoMonto(datos.salarioIntegral)}</dd>
        <dt>Fecha de ingreso</dt>
        <dd>{formatoFecha(datos.fechaIngreso)}</dd>
      </dl>
      <div className="acciones">
        <button
          type="button"
          className="boton"
          ref={confirmar}
          onClick={onConfirmar}
          disabled={guardando}
        >
          {guardando ? 'Guardando…' : 'Sí, registrar'}
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          onClick={onCorregir}
          disabled={guardando}
        >
          Corregir datos
        </button>
        <button
          type="button"
          className="boton boton-secundario"
          onClick={onCancelar}
          disabled={guardando}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/**
 * Alta y edición de un empleado (UC-03.1). En la edición la cédula se muestra pero no se puede
 * cambiar. Valida en el navegador con los mismos criterios de la API y muestra junto a cada campo
 * lo que la API rechace (cédula repetida, 400 por campo). El alta pide confirmar antes de guardar;
 * mientras tanto el formulario queda oculto, pero con lo escrito, por si hay que corregir.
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
  // Datos ya validados del alta que esperan la confirmación de RRHH.
  const [porConfirmar, setPorConfirmar] = useState<EmpleadoNuevo | null>(null);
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

    if (!empleado) {
      setPorConfirmar(datos);
      return;
    }
    const cambios = cambiosDe(empleado, datos);
    if (Object.keys(cambios).length === 0) {
      setSinCambios(true);
      return;
    }
    await guardar(datos, cambios);
  }

  /** `cambios` solo en la edición; sin él se registra al empleado nuevo. */
  async function guardar(datos: EmpleadoNuevo, cambios?: EmpleadoCambios) {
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
      // Se vuelve al formulario ya visible para poder enfocar el campo con error.
      flushSync(() => setPorConfirmar(null));
      setErrores(campos);
      setGeneral(mensaje);
      enfocarPrimerError(campos);
    } finally {
      setGuardando(false);
    }
  }

  function corregir() {
    flushSync(() => setPorConfirmar(null));
    entradas.current.cedula?.focus();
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
    <section
      className={`panel${porConfirmar ? ' panel-confirmacion' : ''}`}
      aria-labelledby={`${id}-titulo`}
    >
      <h2 id={`${id}-titulo`}>{editando ? 'Editar empleado' : 'Registrar empleado'}</h2>
      {porConfirmar && (
        <ConfirmarRegistro
          datos={porConfirmar}
          guardando={guardando}
          onConfirmar={() => void guardar(porConfirmar)}
          onCorregir={corregir}
          onCancelar={onCancelar}
        />
      )}
      <form
        className="formulario formulario-empleado"
        onSubmit={enviar}
        noValidate
        hidden={porConfirmar !== null}
      >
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
