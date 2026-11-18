/**
 * Capa de dominio/entrada: esquemas zod que validan los datos de empleados (alta, cambios y filtros)
 * y la función que escapa la búsqueda. No consulta la base de datos. Los usan las rutas de CU-03.
 */

import { z } from 'zod';
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';

/**
 * Esquemas de entrada de CU-03 (zod). Un `ZodError` lo convierte en `400 VALIDACION` el
 * manejador común, con el campo y un mensaje pensado para la persona que llena el formulario.
 */

/** Cédula venezolana: V o E, un guion y de 6 a 9 dígitos (se guarda en mayúsculas). */
export const FORMATO_CEDULA = /^[VE]-\d{6,9}$/;
/** Ninguna persona de la nómina ingresó antes de esta fecha. */
export const FECHA_INGRESO_MINIMA = '1950-01-01';
/**
 * Cifras enteras del salario. Con diez, el salario cabe de sobra en `NUMERIC(14,2)` y la garantía
 * que se calcula de él (unas decenas de veces el salario) también. El extremo de un salario enorme
 * con ingreso en 1950 sí podría desbordarla: el servicio lo rechaza con un mensaje claro.
 */
export const MAX_ENTEROS_SALARIO = 10;
export const SALARIO_MAXIMO = `${'9'.repeat(MAX_ENTEROS_SALARIO)}.99`;

// Largos máximos de los campos de texto, iguales a los de las columnas de la base de datos.
const MAX_NOMBRE = 200;
const MAX_AREA_Y_CARGO = 100;
/** Largo máximo de lo que se escribe en la búsqueda y en el filtro por área. */
const MAX_BUSQUEDA = 100;

// Mensaje para quien intente crear la cuenta de usuario junto con el alta del empleado.
const MENSAJE_CREAR_USUARIO =
  'Crear la cuenta desde el alta llega en la iteración 2; créala desde Usuarios de la empresa';

/** `z.string()` con un mensaje en español cuando el campo falta o no es texto. */
const texto = (falta: string) =>
  z.string({ error: (iss) => (iss.input === undefined ? falta : 'Debe ser un texto') });

// Esquemas de cada campo, reutilizados en el alta y en la modificación.
const nombre = texto('Indica el nombre')
  .trim()
  .min(1, 'Indica el nombre')
  .max(MAX_NOMBRE, `El nombre no puede superar los ${MAX_NOMBRE} caracteres`);

const area = texto('Indica el área')
  .trim()
  .min(1, 'Indica el área')
  .max(MAX_AREA_Y_CARGO, `El área no puede superar los ${MAX_AREA_Y_CARGO} caracteres`);

const cargo = texto('Indica el cargo')
  .trim()
  .min(1, 'Indica el cargo')
  .max(MAX_AREA_Y_CARGO, `El cargo no puede superar los ${MAX_AREA_Y_CARGO} caracteres`);

// La cédula se normaliza a mayúsculas antes de validar el formato.
const cedula = texto('Indica la cédula')
  .trim()
  .toUpperCase()
  .regex(
    FORMATO_CEDULA,
    'La cédula debe tener el formato V-12345678 o E-12345678 (de 6 a 9 dígitos)',
  );

/** Primer problema del salario, o `null` si es válido. Es texto: nunca pasa por un `number`. */
function problemaDelSalario(valor: string): string | null {
  // El salario viaja como texto con exactamente dos decimales; no se acepta número ni formato libre.
  if (!/^\d+\.\d{2}$/.test(valor)) {
    return 'El salario integral debe tener dos decimales, por ejemplo "1500.00"';
  }
  // La posición del punto es la cantidad de cifras enteras.
  if (valor.indexOf('.') > MAX_ENTEROS_SALARIO) {
    return `El salario integral no puede superar ${SALARIO_MAXIMO}`;
  }
  if (!/[1-9]/.test(valor)) return 'El salario integral debe ser mayor que cero';
  return null;
}

// Esquema del salario integral mensual; reutiliza `problemaDelSalario` para el mensaje.
const salarioIntegral = texto('Indica el salario integral').superRefine((valor, ctx) => {
  const problema = problemaDelSalario(valor);
  if (problema) ctx.addIssue({ code: 'custom', message: problema });
});

/** Fecha de calendario real, de 1950 en adelante y no posterior a hoy (hora de Caracas). */
const fechaDeIngreso = (hoy: () => string) =>
  z.iso
    .date({
      error: (iss) =>
        iss.input === undefined
          ? 'Indica la fecha de ingreso'
          : iss.code === 'invalid_type'
            ? 'Debe ser un texto'
            : 'La fecha de ingreso debe ser una fecha real con formato AAAA-MM-DD',
    })
    .pipe(
      z
        .string()
        .refine(
          (fecha) => fecha >= FECHA_INGRESO_MINIMA,
          'La fecha de ingreso no puede ser anterior al 1 de enero de 1950',
        )
        .refine((fecha) => fecha <= hoy(), 'La fecha de ingreso no puede ser posterior a hoy'),
    );

/** Si el cuerpo no es un objeto, o trae campos que no existen, el mensaje se dice en español. */
const errorDelCuerpo = (iss: { code: string; expected?: unknown; keys?: string[] }) => {
  if (iss.code === 'unrecognized_keys') {
    return `Estos campos no se pueden enviar: ${(iss.keys ?? []).join(', ')}`;
  }
  if (iss.code === 'invalid_type' && iss.expected === 'object') {
    return 'Envía los datos como un objeto JSON';
  }
  return undefined;
};

/**
 * Los esquemas de alta y modificación. `hoy` se evalúa al validar (no al cargar el módulo) y se
 * puede inyectar para probar los bordes de la fecha de ingreso.
 */
export function crearEsquemasEmpleado(hoy: () => string = () => hoyEnCaracas()) {
  const fechaIngreso = fechaDeIngreso(hoy);

  // Alta: todos los campos son obligatorios y no se aceptan campos desconocidos.
  const nuevo = z.object(
    {
      cedula,
      nombre,
      area,
      cargo,
      salarioIntegral,
      fechaIngreso,
      // Crear la cuenta desde el alta es de la iteración 2: se avisa, no se ignora en silencio.
      crearUsuario: z.never({ error: MENSAJE_CREAR_USUARIO }).optional(),
    },
    { error: errorDelCuerpo },
  );

  // Modificación: todos los campos son opcionales, pero debe venir al menos uno.
  const cambios = z
    .object(
      {
        nombre: nombre.optional(),
        area: area.optional(),
        cargo: cargo.optional(),
        salarioIntegral: salarioIntegral.optional(),
        fechaIngreso: fechaIngreso.optional(),
        // La cédula identifica al empleado dentro de la empresa: no se edita.
        cedula: z.never({ error: 'La cédula no se puede modificar' }).optional(),
      },
      { error: errorDelCuerpo },
    )
    .strict()
    .refine(
      (c) => Object.values(c).some((valor) => valor !== undefined),
      'Indica al menos un dato para modificar',
    );

  return { nuevo, cambios };
}

// Versión lista para usar, con la fecha de hoy real; las pruebas usan `crearEsquemasEmpleado` con otra fecha.
export const { nuevo: esquemaEmpleadoNuevo, cambios: esquemaEmpleadoCambios } =
  crearEsquemasEmpleado();

/**
 * Un parámetro de la URL vacío (`?area=`) equivale a no filtrar: así el formulario no tiene
 * que quitar los campos en blanco antes de pedir el listado.
 */
const filtroDeTexto = (maximo: number, mensajeMaximo: string) =>
  z
    .string({ error: 'Debe ser un texto' })
    .trim()
    .max(maximo, mensajeMaximo)
    .transform((valor) => (valor === '' ? undefined : valor))
    .optional();

/** Filtros de `GET /empleados` (la paginación la lee `leerPaginacion`). */
export const esquemaFiltrosEmpleados = z.object({
  buscar: filtroDeTexto(
    MAX_BUSQUEDA,
    `La búsqueda no puede superar los ${MAX_BUSQUEDA} caracteres`,
  ),
  area: filtroDeTexto(MAX_BUSQUEDA, `El área no puede superar los ${MAX_BUSQUEDA} caracteres`),
  // Los query params llegan como texto: "true" o "false" se convierten a booleano.
  activo: z
    .enum(['true', 'false'], { error: 'El filtro "activo" debe ser true o false' })
    .transform((valor) => valor === 'true')
    .optional(),
});

/**
 * Escapa los comodines de LIKE (`%`, `_`) y el propio carácter de escape (`\`) para que lo que
 * escribe la persona se busque de forma literal: buscar "100%" no debe traer a todos.
 * Se usa siempre con `ESCAPE '\'` en la consulta.
 */
export const escaparComodines = (busqueda: string): string => busqueda.replace(/[\\%_]/g, '\\$&');
