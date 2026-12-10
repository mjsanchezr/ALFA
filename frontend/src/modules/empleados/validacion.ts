/**
 * Validación del formulario de empleados en el navegador, con los mismos criterios que la API, para
 * que la persona vea sus errores antes de enviar.
 *
 * Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
 *   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
 */
import { ErrorDeApi } from '../../shared/api/cliente';
import type { EmpleadoNuevo } from './api';
import { formatoMonto, hoy as hoyEnCaracas, normalizarMonto } from '../solicitudes/formato';

/**
 * Validación del formulario de empleados en el navegador. Usa los mismos criterios y casi los
 * mismos mensajes que la API (backend/src/modules/empleados/dominio/esquemas.ts), para que quien se
 * equivoca lo sepa antes de enviar; la API vuelve a validar todo.
 *
 * Los campos del formulario, en el orden en que se muestran; sirve también para ubicar errores de la API.
 */
export const CAMPOS_EMPLEADO = [
  'cedula',
  'nombre',
  'area',
  'cargo',
  'salarioIntegral',
  'fechaIngreso',
] as const;
/** Nombre de un campo del formulario (la unión de los textos de arriba). */
export type CampoEmpleado = (typeof CAMPOS_EMPLEADO)[number];

/** Lo que escribe la persona: todo texto, el salario tal como lo tecleó ("1.500,50"). */
export type ValoresEmpleado = Record<CampoEmpleado, string>;
/** Mensaje de error por campo; solo aparecen los campos con problema. */
export type ErroresEmpleado = Partial<Record<CampoEmpleado, string>>;

/** Fecha de ingreso más antigua que se acepta. */
export const FECHA_INGRESO_MINIMA = '1950-01-01';
/** Con 10 cifras enteras la garantía que se calcula del salario cabe en la base de datos. */
export const MAX_ENTEROS_SALARIO = 10;
/** Salario más alto permitido (se usa en el mensaje de error). */
export const SALARIO_MAXIMO = `${'9'.repeat(MAX_ENTEROS_SALARIO)}.99`;

// Cédula venezolana (V) o de extranjero (E), guion y de 6 a 9 dígitos.
const FORMATO_CEDULA = /^[VE]-\d{6,9}$/;

/**
 * ¿`AAAA-MM-DD` es un día que existe en el calendario? (rechaza 30 de febrero, mes 13…)
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/validacion.ts:91 (validarEmpleado)
 */
export function esFechaReal(texto: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia
  );
}

/**
 * Revisa un campo de texto obligatorio con largo máximo. Devuelve el mensaje de error o `null` si está bien.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/validacion.ts:91 (validarEmpleado)
 */
function problemaDeTexto(valor: string, falta: string, maximo: number, demasiado: string) {
  const limpio = valor.trim();
  if (!limpio) return falta;
  if (limpio.length > maximo) return demasiado;
  return null;
}

/** Resultado de validar: o hay `errores` (y `datos` es `null`) o hay `datos` listos para enviar. */
export interface ResultadoValidacion {
  errores: ErroresEmpleado;
  /** Los datos listos para enviar (cédula en mayúsculas, salario con punto); `null` si hay errores. */
  datos: EmpleadoNuevo | null;
}

/**
 * Valida el formulario. Con `cedulaEditable: false` (edición) no se revisa la cédula: no se
 * puede cambiar, así que se devuelve tal cual. `hoy` se puede inyectar para probar los bordes.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:244 (enviar)
 *   Después: frontend/src/modules/solicitudes/formato.ts:113 (hoy)
 *   Después: frontend/src/modules/empleados/validacion.ts:67 (problemaDeTexto)
 *   Después: frontend/src/modules/solicitudes/formato.ts:37 (normalizarMonto) y 2 más
 */
export function validarEmpleado(
  valores: ValoresEmpleado,
  opciones: { cedulaEditable?: boolean; hoy?: string } = {},
): ResultadoValidacion {
  const { cedulaEditable = true, hoy = hoyEnCaracas() } = opciones;
  const errores: ErroresEmpleado = {};

  // La cédula se normaliza a mayúsculas (v-123 → V-123) antes de revisarla.
  const cedula = valores.cedula.trim().toUpperCase();
  if (cedulaEditable) {
    if (!cedula) errores.cedula = 'Indica la cédula';
    else if (!FORMATO_CEDULA.test(cedula)) {
      errores.cedula = 'La cédula debe tener el formato V-12345678 o E-12345678 (de 6 a 9 dígitos)';
    }
  }

  // Nombre, área y cargo se validan igual: obligatorio y con largo máximo. Cada fila: campo, mensaje si falta, máximo, mensaje si se pasa.
  const textos = [
    ['nombre', 'Indica el nombre', 200, 'El nombre no puede superar los 200 caracteres'],
    ['area', 'Indica el área', 100, 'El área no puede superar los 100 caracteres'],
    ['cargo', 'Indica el cargo', 100, 'El cargo no puede superar los 100 caracteres'],
  ] as const;
  for (const [campo, falta, maximo, demasiado] of textos) {
    const problema = problemaDeTexto(valores[campo], falta, maximo, demasiado);
    if (problema) errores[campo] = problema;
  }

  // El salario se escribe como lo teclea la persona ("1.500,50"); se convierte al formato de la API y se valida que no pase de 10 cifras enteras.
  let salario = '';
  if (!valores.salarioIntegral.trim()) {
    errores.salarioIntegral = 'Indica el salario integral';
  } else {
    const monto = normalizarMonto(valores.salarioIntegral);
    if (!monto) {
      errores.salarioIntegral =
        'Escribe un salario mayor que cero, con hasta dos decimales, por ejemplo 1.500,00';
    } else if (monto.split('.')[0].length > MAX_ENTEROS_SALARIO) {
      errores.salarioIntegral = `El salario integral no puede superar ${formatoMonto(SALARIO_MAXIMO)}`;
    } else {
      salario = monto;
    }
  }

  // La fecha debe existir en el calendario, no ser anterior a 1950 ni futura (comparar textos AAAA-MM-DD equivale a comparar fechas).
  const fecha = valores.fechaIngreso;
  if (!fecha) errores.fechaIngreso = 'Indica la fecha de ingreso';
  else if (!esFechaReal(fecha)) {
    errores.fechaIngreso = 'La fecha de ingreso debe ser una fecha real con formato AAAA-MM-DD';
  } else if (fecha < FECHA_INGRESO_MINIMA) {
    errores.fechaIngreso = 'La fecha de ingreso no puede ser anterior al 1 de enero de 1950';
  } else if (fecha > hoy) {
    errores.fechaIngreso = 'La fecha de ingreso no puede ser posterior a hoy';
  }

  if (Object.keys(errores).length > 0) return { errores, datos: null };
  return {
    errores,
    datos: {
      cedula,
      nombre: valores.nombre.trim(),
      area: valores.area.trim(),
      cargo: valores.cargo.trim(),
      salarioIntegral: salario,
      fechaIngreso: fecha,
    },
  };
}

/** Errores de la API repartidos para mostrarlos en la pantalla. */
export interface ErroresDelServidor {
  /** Mensajes que van junto a cada campo. */
  campos: ErroresEmpleado;
  /** Lo que no se puede atribuir a un campo (o un fallo de conexión). */
  general: string | null;
}

/**
 * Reparte el error que devolvió la API: la cédula repetida (409) va junto a la cédula, los
 * campos inválidos de un 400 VALIDACION van junto a su campo y el resto es un mensaje general.
 */
// Un error que no es de la API (por ejemplo, sin red) no trae detalles útiles: mensaje genérico.
// Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
//   Antes:   frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:280 (guardar)
export function erroresDelServidor(err: unknown): ErroresDelServidor {
  if (!(err instanceof ErrorDeApi)) {
    return { campos: {}, general: 'No se pudo conectar con ALFA' };
  }
  if (err.estado === 409 && err.codigo === 'DUPLICADO') {
    return { campos: { cedula: err.message }, general: null };
  }
  if (err.codigo === 'VALIDACION' && Array.isArray(err.detalles)) {
    const campos: ErroresEmpleado = {};
    const sueltos: string[] = [];
    for (const d of err.detalles as { campo?: string; mensaje?: string }[]) {
      const mensaje = d.mensaje ?? 'Dato inválido';
      const campo = CAMPOS_EMPLEADO.find((c) => c === d.campo);
      if (campo) campos[campo] ??= mensaje;
      else sueltos.push(mensaje);
    }
    // Si la API no dio ningún detalle aprovechable, se muestra su mensaje general.
    const hayAlgo = Object.keys(campos).length > 0 || sueltos.length > 0;
    return { campos, general: hayAlgo ? sueltos.join(' ') || null : err.message };
  }
  return { campos: {}, general: err.message };
}
