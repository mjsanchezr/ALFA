/**
 * Pruebas de CU-03 Empleados en el navegador: acceso por rol (sin sesión, EMPLEADO, ADMIN_RRHH y roles
 * sin acceso), listado con búsqueda, filtros y paginación, alta con confirmación, edición, desactivación,
 * saldo, la vista del propio empleado y la validación del formulario con el reparto de errores de la API.
 * La API se simula con un `fetch` falso (`simularApi`); no hay servidor ni base de datos.
 *
 * Qué prueba: shared/src/index.ts, frontend/src/App.tsx, frontend/src/shared/api/cliente.ts,
 *   frontend/src/modules/solicitudes/formato.ts, frontend/src/modules/empleados/validacion.ts.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Empleado, Rol, SaldoDisponible, TipoDeAnticipo, Usuario } from '@alfa/shared';
import { App } from '../../../App';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { formatoFecha, hoy } from '../../solicitudes/formato';
import { erroresDelServidor, esFechaReal, validarEmpleado } from '../validacion';

// Ids fijos para los datos de prueba: la empresa, dos empleados (EMPLEADO y OTRO) y el tipo de anticipo.
const EMPRESA = '11111111-1111-4111-8111-111111111111';
const EMPLEADO = 'eeeeeeee-0000-4000-8000-000000000001';
const OTRO = 'eeeeeeee-0000-4000-8000-000000000002';
const TIPO = 'aaaaaaaa-0000-4000-8000-000000000001';

/** Deja una sesión guardada (token y usuario) como si la persona hubiera iniciado sesión con ese rol. Solo el rol EMPLEADO tiene `empleadoId`. */
function iniciarSesionComo(rol: Rol, empleadoId: string | null = EMPLEADO) {
  const usuario: Usuario = {
    id: 'cccccccc-0000-4000-8000-000000000001',
    empresaId: EMPRESA,
    empleadoId: rol === 'EMPLEADO' ? empleadoId : null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

/** Empleado de ejemplo (activo, área Operaciones); `cambios` sobreescribe campos. */
const ana = (cambios: Partial<Empleado> = {}): Empleado => ({
  id: EMPLEADO,
  empresaId: EMPRESA,
  cedula: 'V-20111222',
  nombre: 'Ana Pérez',
  area: 'Operaciones',
  cargo: 'Analista',
  salarioIntegral: '1500.50',
  fechaIngreso: '2023-01-16',
  activo: true,
  ...cambios,
});

/** Segundo empleado de ejemplo, para listas con más de una fila. */
const luis = (cambios: Partial<Empleado> = {}): Empleado =>
  ana({
    id: OTRO,
    cedula: 'V-18333444',
    nombre: 'Luis Rojas',
    area: 'Ventas',
    cargo: 'Vendedor',
    salarioIntegral: '400.00',
    fechaIngreso: '2020-05-04',
    ...cambios,
  });

/** Arma una respuesta paginada de la API con los empleados dados. */
const pagina = (datos: Empleado[], cambios: Record<string, unknown> = {}) => ({
  datos,
  pagina: 1,
  tamanoPagina: 20,
  total: datos.length,
  ...cambios,
});

/** Saldo de ejemplo: tope de 750 (75 % de la garantía), 300 ya pagados y 450 disponibles. */
const saldo: SaldoDisponible = {
  empleadoId: EMPLEADO,
  tipoId: TIPO,
  garantiaAcumulada: '1000.00',
  tope: '750.00',
  montoAnticipado: '300.00',
  montoComprometido: '0.00',
  montoDisponible: '450.00',
  fechaCalculo: '2026-09-30T16:00:00.000Z',
};

/** Tipo de anticipo de prestaciones (LOTTT Art. 144, tope del 75 %) que la pantalla usa para mostrar el nombre del saldo. */
const tipoPrestaciones = {
  id: TIPO,
  empresaId: EMPRESA,
  codigo: 'PRESTACIONES',
  nombre: 'Anticipo de prestaciones sociales',
  baseLegal: 'Art. 144 LOTTT',
  topePorcentaje: '75.00',
  topeMonto: null,
  causalesPermitidas: ['SALUD'],
  soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
  activo: true,
} satisfies TipoDeAnticipo;

// Lo que responde el `fetch` falso: código HTTP (200 por defecto) y cuerpo JSON.
type Respuesta = { estado?: number; cuerpo?: unknown };
type Manejador = (cuerpo: unknown, consulta: URLSearchParams) => Respuesta;
// Registro de cada petición que hizo la pantalla, para comprobar qué se pidió y qué se envió.
interface Llamada {
  clave: string;
  metodo: string;
  ruta: string;
  consulta: URLSearchParams;
  cuerpo: unknown;
}

/** fetch falso: responde según "MÉTODO /ruta" (sin /api ni consulta) y guarda cada llamada. */
function simularApi(rutas: Record<string, Manejador | Respuesta>) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const direccion = new URL(url, 'http://alfa.test');
      const metodo = init.method ?? 'GET';
      const ruta = direccion.pathname.replace(/^\/api/, '');
      const cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      const clave = `${metodo} ${ruta}`;
      llamadas.push({ clave, metodo, ruta, consulta: direccion.searchParams, cuerpo });
      const manejador = rutas[clave];
      const r =
        typeof manejador === 'function'
          ? manejador(cuerpo, direccion.searchParams)
          : (manejador ?? {
              estado: 404,
              cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: `Sin simular: ${clave}` },
            });
      return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
        status: r.estado ?? 200,
      });
    }),
  );
  return llamadas;
}

/** Solo las llamadas al listado de empleados. */
const listados = (llamadas: Llamada[]) => llamadas.filter((l) => l.clave === 'GET /empleados');

/** Muestra la aplicación completa en la ruta indicada (por defecto la pantalla de empleados). */
const renderizar = (ruta = '/empleados') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

/** Fecha de mañana (AAAA-MM-DD), para probar que una fecha futura se rechaza. */
const manana = () => {
  const d = new Date(`${hoy()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Valor de una de las cifras del saldo, por su etiqueta. */
const cifra = (etiqueta: string) => screen.getByText(etiqueta).closest('.cifra') as HTMLElement;

// Cada prueba parte sin sesión y sin `fetch` simulado.
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('CU-03 sin sesión y roles sin acceso', () => {
  it('sin sesión lleva al inicio de sesión y no llama a la API', () => {
    const llamadas = simularApi({});
    renderizar();
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(llamadas).toHaveLength(0);
  });

  it.each(['TESORERIA', 'FINANZAS', 'ADMIN_PLATAFORMA'] as const)(
    'el rol %s ve que la sección no aplica y no llama a la API',
    (rol) => {
      iniciarSesionComo(rol);
      const llamadas = simularApi({});
      renderizar();
      expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Registrar empleado' })).not.toBeInTheDocument();
      expect(llamadas).toHaveLength(0);
    },
  );
});

describe('CU-03 RRHH: listado', () => {
  beforeEach(() => iniciarSesionComo('ADMIN_RRHH'));

  it('lista los empleados activos con montos, fechas y estado con etiqueta', async () => {
    const llamadas = simularApi({ 'GET /empleados': { cuerpo: pagina([ana(), luis()]) } });
    renderizar();
    const fila = (await screen.findByText('Ana Pérez')).closest('tr')!;
    expect(within(fila).getByText('V-20111222')).toBeInTheDocument();
    expect(within(fila).getByText('Operaciones')).toBeInTheDocument();
    expect(within(fila).getByText('Analista')).toBeInTheDocument();
    expect(within(fila).getByText('Bs. 1.500,50')).toBeInTheDocument();
    expect(within(fila).getByText(formatoFecha('2023-01-16'))).toBeInTheDocument();
    expect(within(fila).getByText('Activo', { selector: '.estado' })).toBeInTheDocument();
    expect(screen.getByText('Bs. 400,00')).toBeInTheDocument();

    // Por defecto pide solo los activos, la primera página.
    const peticion = llamadas[0];
    expect(peticion.clave).toBe('GET /empleados');
    expect(Object.fromEntries(peticion.consulta)).toEqual({
      pagina: '1',
      tamanoPagina: '20',
      activo: 'true',
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Empleados' })).toBeInTheDocument();
  });

  it('los inactivos se ven con su etiqueta y sin acciones de edición ni desactivación', async () => {
    simularApi({
      'GET /empleados': { cuerpo: pagina([ana(), luis({ activo: false })]) },
    });
    renderizar();
    const filaInactivo = (await screen.findByText('Luis Rojas')).closest('tr')!;
    expect(within(filaInactivo).getByText('Inactivo', { selector: '.estado' })).toBeInTheDocument();
    expect(
      within(filaInactivo).getByRole('button', { name: 'Ver saldo de Luis Rojas' }),
    ).toBeInTheDocument();
    expect(within(filaInactivo).queryByRole('button', { name: /Editar|Desactivar/ })).toBeNull();
    const filaActivo = screen.getByText('Ana Pérez').closest('tr')!;
    expect(
      within(filaActivo).getByRole('button', { name: 'Editar a Ana Pérez' }),
    ).toBeInTheDocument();
    expect(
      within(filaActivo).getByRole('button', { name: 'Desactivar a Ana Pérez' }),
    ).toBeInTheDocument();
  });

  it('busca por cédula o nombre y por área, y cambia entre activos, inactivos y todos', async () => {
    const llamadas = simularApi({ 'GET /empleados': { cuerpo: pagina([ana()]) } });
    renderizar();
    await screen.findByText('Ana Pérez');

    const busqueda = within(screen.getByRole('search', { name: 'Buscar empleados' }));
    fireEvent.change(busqueda.getByLabelText('Buscar por cédula o nombre'), {
      target: { value: '  ana ' },
    });
    fireEvent.change(busqueda.getByLabelText('Área'), { target: { value: 'Operaciones' } });
    fireEvent.click(busqueda.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => expect(listados(llamadas)).toHaveLength(2));
    expect(Object.fromEntries(listados(llamadas)[1].consulta)).toEqual({
      pagina: '1',
      tamanoPagina: '20',
      buscar: 'ana',
      area: 'Operaciones',
      activo: 'true',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Inactivos' }));
    await waitFor(() => expect(listados(llamadas)).toHaveLength(3));
    expect(listados(llamadas)[2].consulta.get('activo')).toBe('false');
    expect(listados(llamadas)[2].consulta.get('buscar')).toBe('ana');

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    await waitFor(() => expect(listados(llamadas)).toHaveLength(4));
    expect(listados(llamadas)[3].consulta.has('activo')).toBe(false);
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Inactivos' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('pagina: muestra "Página 1 de 3" y pide la siguiente', async () => {
    const llamadas = simularApi({
      'GET /empleados': (_cuerpo, consulta) => ({
        cuerpo: pagina([consulta.get('pagina') === '2' ? luis() : ana()], { total: 45 }),
      }),
    });
    renderizar();
    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();
    expect(listados(llamadas)[1].consulta.get('pagina')).toBe('2');
    expect(screen.getByText('Luis Rojas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
  });

  it('una sola página no muestra la paginación', async () => {
    simularApi({ 'GET /empleados': { cuerpo: pagina([ana()]) } });
    renderizar();
    await screen.findByText('Ana Pérez');
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument();
  });

  it('mientras carga avisa, y sin empleados lo dice según el filtro', async () => {
    simularApi({ 'GET /empleados': { cuerpo: pagina([]) } });
    renderizar();
    expect(screen.getByText('Cargando empleados…')).toBeInTheDocument();
    expect(await screen.findByText(/Todavía no hay empleados activos/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Inactivos' }));
    expect(await screen.findByText('No hay empleados inactivos.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(await screen.findByText(/Todavía no hay empleados registrados/)).toBeInTheDocument();

    const busqueda = within(screen.getByRole('search'));
    fireEvent.change(busqueda.getByLabelText('Buscar por cédula o nombre'), {
      target: { value: 'nadie' },
    });
    fireEvent.click(busqueda.getByRole('button', { name: 'Buscar' }));
    expect(
      await screen.findByText('No hay empleados que coincidan con la búsqueda.'),
    ).toBeInTheDocument();
  });

  it('muestra el error del servidor con role="alert"', async () => {
    simularApi({
      'GET /empleados': {
        estado: 403,
        cuerpo: { codigo: 'ACCESO_DENEGADO', mensaje: 'Acceso denegado' },
      },
    });
    renderizar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Acceso denegado');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('si no hay conexión, lo dice en lugar de un error técnico', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')));
    renderizar();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con ALFA');
  });
});

describe('CU-03 RRHH: alta', () => {
  beforeEach(() => iniciarSesionComo('ADMIN_RRHH'));

  // Abre el formulario de alta como RRHH; devuelve las llamadas hechas y un buscador acotado al formulario.
  async function abrirFormulario(rutas: Record<string, Manejador | Respuesta> = {}) {
    const llamadas = simularApi({ 'GET /empleados': { cuerpo: pagina([ana()]) }, ...rutas });
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar empleado' }));
    const formulario = within(screen.getByRole('region', { name: 'Registrar empleado' }));
    return { llamadas, formulario };
  }

  // Escribe en los campos del formulario (por su etiqueta visible) los valores dados.
  const llenar = (formulario: ReturnType<typeof within>, valores: Record<string, string>) => {
    const etiquetas: Record<string, string> = {
      cedula: 'Cédula',
      nombre: 'Nombre completo',
      area: 'Área',
      cargo: 'Cargo',
      salario: 'Salario integral mensual (Bs.)',
      fecha: 'Fecha de ingreso',
    };
    for (const [campo, valor] of Object.entries(valores)) {
      fireEvent.change(formulario.getByLabelText(etiquetas[campo]), { target: { value: valor } });
    }
  };

  const completos = {
    cedula: 'v-12345678',
    nombre: ' Luisa Rojas ',
    area: 'Finanzas',
    cargo: 'Contadora',
    salario: '1.500,50',
    fecha: '2023-01-16',
  };

  /** Guarda y confirma el resumen: el alta no llega a la API sin la confirmación de RRHH. */
  const guardarYConfirmar = async (formulario: ReturnType<typeof within>) => {
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));
    fireEvent.click(await formulario.findByRole('button', { name: 'Sí, registrar' }));
  };

  it('abre el formulario con el foco en la cédula', async () => {
    const { formulario } = await abrirFormulario();
    expect(formulario.getByLabelText('Cédula')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Registrar empleado' })).not.toBeInTheDocument();
    expect(formulario.getByRole('button', { name: 'Guardar empleado' })).toBeInTheDocument();
  });

  it('registra: envía los datos normalizados, avisa y recarga el listado', async () => {
    const creado = ana({ id: OTRO, cedula: 'V-12345678', nombre: 'Luisa Rojas' });
    const { llamadas, formulario } = await abrirFormulario({
      'POST /empleados': { estado: 201, cuerpo: creado },
    });
    llenar(formulario, completos);
    await guardarYConfirmar(formulario);

    expect(await screen.findByText('Empleado registrado: Luisa Rojas.')).toBeInTheDocument();
    const envio = llamadas.find((l) => l.clave === 'POST /empleados')!;
    expect(envio.cuerpo).toEqual({
      cedula: 'V-12345678',
      nombre: 'Luisa Rojas',
      area: 'Finanzas',
      cargo: 'Contadora',
      salarioIntegral: '1500.50',
      fechaIngreso: '2023-01-16',
    });
    expect(screen.queryByRole('region', { name: 'Registrar empleado' })).not.toBeInTheDocument();
    await waitFor(() => expect(listados(llamadas)).toHaveLength(2));
  });

  it('una cédula repetida (409) se muestra junto a la cédula y conserva lo escrito', async () => {
    const { formulario } = await abrirFormulario({
      'POST /empleados': {
        estado: 409,
        cuerpo: {
          codigo: 'DUPLICADO',
          mensaje: 'Ya existe un empleado con esa cédula en la empresa',
        },
      },
    });
    llenar(formulario, completos);
    await guardarYConfirmar(formulario);

    const cedula = formulario.getByLabelText('Cédula');
    await waitFor(() => expect(cedula).toHaveAttribute('aria-invalid', 'true'));
    expect(cedula).toHaveAccessibleDescription(
      /Ya existe un empleado con esa cédula en la empresa/,
    );
    expect(cedula).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Revisa los datos marcados');
    // El formulario sigue abierto con lo que se había escrito.
    expect(cedula).toHaveValue('v-12345678');
    expect(formulario.getByLabelText('Nombre completo')).toHaveValue(' Luisa Rojas ');
    expect(formulario.getByRole('button', { name: 'Guardar empleado' })).toBeEnabled();
  });

  it('los errores 400 por campo del servidor aparecen junto a cada campo', async () => {
    const { formulario } = await abrirFormulario({
      'POST /empleados': {
        estado: 400,
        cuerpo: {
          codigo: 'VALIDACION',
          mensaje: 'Datos de entrada inválidos',
          detalles: [
            { campo: 'fechaIngreso', mensaje: 'La fecha de ingreso no puede ser posterior a hoy' },
            { campo: 'salarioIntegral', mensaje: 'El salario integral debe ser mayor que cero' },
            { campo: 'crearUsuario', mensaje: 'Crear la cuenta llega en la iteración 2' },
          ],
        },
      },
    });
    llenar(formulario, completos);
    await guardarYConfirmar(formulario);

    await waitFor(() =>
      expect(formulario.getByLabelText('Fecha de ingreso')).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(formulario.getByLabelText('Fecha de ingreso')).toHaveAccessibleDescription(
      'La fecha de ingreso no puede ser posterior a hoy',
    );
    expect(formulario.getByLabelText('Salario integral mensual (Bs.)')).toHaveAccessibleDescription(
      /El salario integral debe ser mayor que cero/,
    );
    // Lo que no es de un campo del formulario va en el aviso general.
    expect(screen.getByRole('alert')).toHaveTextContent('Crear la cuenta llega en la iteración 2');
    // El foco va al primer campo con error.
    expect(formulario.getByLabelText('Salario integral mensual (Bs.)')).toHaveFocus();
  });

  it('un error del servidor sin campo se muestra como aviso general y se puede reintentar', async () => {
    const { formulario } = await abrirFormulario({
      'POST /empleados': {
        estado: 500,
        cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' },
      },
    });
    llenar(formulario, completos);
    await guardarYConfirmar(formulario);
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
    expect(formulario.getByRole('button', { name: 'Guardar empleado' })).toBeEnabled();
  });

  it('valida en el navegador: sin datos no llama a la API y marca cada campo', async () => {
    const { llamadas, formulario } = await abrirFormulario();
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));

    for (const mensaje of [
      'Indica la cédula',
      'Indica el nombre',
      'Indica el área',
      'Indica el cargo',
      'Indica el salario integral',
      'Indica la fecha de ingreso',
    ]) {
      expect(await screen.findByText(mensaje)).toBeInTheDocument();
    }
    expect(screen.getByRole('alert')).toHaveTextContent('Revisa los datos marcados');
    expect(formulario.getByLabelText('Cédula')).toHaveFocus();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it.each([
    ['cédula con la letra J', { cedula: 'J-12345678' }, /formato V-12345678 o E-12345678/],
    ['cédula con pocos dígitos', { cedula: 'V-123' }, /\(de 6 a 9 dígitos\)/],
    ['salario cero', { salario: '0' }, /mayor que cero/],
    ['salario con letras', { salario: 'mucho' }, /mayor que cero/],
    [
      'salario de 11 cifras',
      { salario: '10000000000' },
      /no puede superar Bs\. 9\.999\.999\.999,99/,
    ],
    ['ingreso anterior a 1950', { fecha: '1949-12-31' }, /anterior al 1 de enero de 1950/],
    ['ingreso de mañana', { fecha: manana() }, /posterior a hoy/],
    ['nombre de 201 letras', { nombre: 'x'.repeat(201) }, /no puede superar los 200/],
  ])('rechaza %s sin llamar a la API', async (_caso, cambio, mensaje) => {
    const { llamadas, formulario } = await abrirFormulario();
    llenar(formulario, { ...completos, ...cambio });
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));
    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('cancelar cierra el formulario sin guardar', async () => {
    const { llamadas, formulario } = await abrirFormulario();
    llenar(formulario, completos);
    fireEvent.click(formulario.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('region', { name: 'Registrar empleado' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar empleado' })).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('pide confirmar con un resumen y no llama a la API hasta que RRHH confirma', async () => {
    const { llamadas, formulario } = await abrirFormulario({
      'POST /empleados': { estado: 201, cuerpo: ana({ id: OTRO, nombre: 'Luisa Rojas' }) },
    });
    llenar(formulario, completos);
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));

    const confirmacion = within(
      await screen.findByRole('alertdialog', { name: '¿Registrar a Luisa Rojas?' }),
    );
    // El resumen muestra los datos ya normalizados.
    expect(confirmacion.getByText('V-12345678')).toBeInTheDocument();
    expect(confirmacion.getByText('Bs. 1.500,50')).toBeInTheDocument();
    expect(confirmacion.getByRole('button', { name: 'Sí, registrar' })).toHaveFocus();
    expect(formulario.queryByRole('button', { name: 'Guardar empleado' })).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);

    fireEvent.click(confirmacion.getByRole('button', { name: 'Sí, registrar' }));
    expect(await screen.findByText('Empleado registrado: Luisa Rojas.')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.metodo === 'POST')).toHaveLength(1);
  });

  it('«Corregir datos» vuelve al formulario con lo escrito, sin guardar', async () => {
    const { llamadas, formulario } = await abrirFormulario();
    llenar(formulario, completos);
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));
    fireEvent.click(await formulario.findByRole('button', { name: 'Corregir datos' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(formulario.getByLabelText('Cédula')).toHaveFocus();
    expect(formulario.getByLabelText('Cédula')).toHaveValue('v-12345678');
    expect(formulario.getByLabelText('Nombre completo')).toHaveValue(' Luisa Rojas ');
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('«Cancelar» en la confirmación cierra el formulario sin guardar', async () => {
    const { llamadas, formulario } = await abrirFormulario();
    llenar(formulario, completos);
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar empleado' }));
    fireEvent.click(await formulario.findByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('region', { name: 'Registrar empleado' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar empleado' })).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });
});

describe('CU-03 RRHH: edición', () => {
  beforeEach(() => iniciarSesionComo('ADMIN_RRHH'));

  async function abrirEdicion(rutas: Record<string, Manejador | Respuesta> = {}) {
    const llamadas = simularApi({
      'GET /empleados': { cuerpo: pagina([ana(), luis()]) },
      ...rutas,
    });
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Editar a Ana Pérez' }));
    const formulario = within(screen.getByRole('region', { name: 'Editar empleado' }));
    return { llamadas, formulario };
  }

  it('abre con los datos actuales, la cédula de solo lectura y el foco en el nombre', async () => {
    const { formulario } = await abrirEdicion();
    expect(formulario.getByLabelText('Cédula')).toHaveValue('V-20111222');
    expect(formulario.getByLabelText('Cédula')).toHaveAttribute('readonly');
    expect(formulario.getByText(/no se puede cambiar/)).toBeInTheDocument();
    expect(formulario.getByLabelText('Nombre completo')).toHaveValue('Ana Pérez');
    expect(formulario.getByLabelText('Área')).toHaveValue('Operaciones');
    expect(formulario.getByLabelText('Cargo')).toHaveValue('Analista');
    expect(formulario.getByLabelText('Salario integral mensual (Bs.)')).toHaveValue('1.500,50');
    expect(formulario.getByLabelText('Fecha de ingreso')).toHaveValue('2023-01-16');
    expect(formulario.getByLabelText('Nombre completo')).toHaveFocus();
  });

  it('envía solo lo que cambió, avisa que el saldo se recalculó y recarga', async () => {
    const { llamadas, formulario } = await abrirEdicion({
      [`PUT /empleados/${EMPLEADO}`]: {
        cuerpo: ana({ cargo: 'Gerente', salarioIntegral: '2000.00' }),
      },
    });
    fireEvent.change(formulario.getByLabelText('Cargo'), { target: { value: 'Gerente' } });
    fireEvent.change(formulario.getByLabelText('Salario integral mensual (Bs.)'), {
      target: { value: '2.000,00' },
    });
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se guardaron los cambios de Ana Pérez. Su saldo se recalculó con el nuevo salario o fecha de ingreso.',
    );
    const envio = llamadas.find((l) => l.metodo === 'PUT')!;
    expect(envio.ruta).toBe(`/empleados/${EMPLEADO}`);
    expect(envio.cuerpo).toEqual({ cargo: 'Gerente', salarioIntegral: '2000.00' });
    expect(screen.queryByRole('region', { name: 'Editar empleado' })).not.toBeInTheDocument();
    await waitFor(() => expect(listados(llamadas)).toHaveLength(2));
  });

  it('un cambio que no toca el salario ni el ingreso no menciona el saldo', async () => {
    const { llamadas, formulario } = await abrirEdicion({
      [`PUT /empleados/${EMPLEADO}`]: { cuerpo: ana({ area: 'Control' }) },
    });
    fireEvent.change(formulario.getByLabelText('Área'), { target: { value: ' Control ' } });
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se guardaron los cambios de Ana Pérez.',
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('saldo');
    expect(llamadas.find((l) => l.metodo === 'PUT')!.cuerpo).toEqual({ area: 'Control' });
  });

  it('sin cambios no llama a la API y lo dice', async () => {
    const { llamadas, formulario } = await abrirEdicion();
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('No hiciste ningún cambio.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });

  it('aplica la misma validación del alta, salvo la cédula, que no se revisa', async () => {
    const { llamadas, formulario } = await abrirEdicion();
    fireEvent.change(formulario.getByLabelText('Nombre completo'), { target: { value: '' } });
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Indica el nombre')).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    expect(formulario.getByLabelText('Cédula')).not.toHaveAttribute('aria-invalid');
  });

  it('muestra el error del servidor (por ejemplo, empleado inactivo) y no cierra el formulario', async () => {
    const { formulario } = await abrirEdicion({
      [`PUT /empleados/${EMPLEADO}`]: {
        estado: 409,
        cuerpo: {
          codigo: 'EMPLEADO_INACTIVO',
          mensaje: 'El empleado está inactivo: no se puede modificar',
        },
      },
    });
    fireEvent.change(formulario.getByLabelText('Cargo'), { target: { value: 'Gerente' } });
    fireEvent.click(formulario.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El empleado está inactivo: no se puede modificar',
    );
    expect(screen.getByRole('region', { name: 'Editar empleado' })).toBeInTheDocument();
  });
});

describe('CU-03 RRHH: desactivación', () => {
  beforeEach(() => iniciarSesionComo('ADMIN_RRHH'));

  async function pedirDesactivar(rutas: Record<string, Manejador | Respuesta> = {}) {
    const llamadas = simularApi({
      'GET /empleados': { cuerpo: pagina([ana(), luis()]) },
      ...rutas,
    });
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar a Ana Pérez' }));
    const confirmacion = await screen.findByRole('alertdialog', {
      name: '¿Desactivar a Ana Pérez?',
    });
    return { llamadas, confirmacion: within(confirmacion) };
  }

  it('pide confirmación, explica que se conserva el historial y deja el foco en "Cancelar"', async () => {
    const { llamadas, confirmacion } = await pedirDesactivar();
    expect(
      confirmacion.getByText(/se conservan sus solicitudes, su saldo y su historial/),
    ).toBeInTheDocument();
    expect(confirmacion.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false);
  });

  it('avisa si el empleado tiene solicitudes en curso antes de desactivarlo', async () => {
    const { llamadas, confirmacion } = await pedirDesactivar({
      'GET /solicitudes': (_cuerpo, consulta) => ({
        cuerpo: {
          datos: [],
          pagina: 1,
          tamanoPagina: 1,
          total: consulta.get('estado') === 'EN_REVISION' ? 2 : 1,
        },
      }),
    });
    expect(
      await confirmacion.findByText(
        /Tiene 3 solicitudes en curso \(en revisión o con el pago instruido\)/,
      ),
    ).toBeInTheDocument();
    const consultas = llamadas.filter((l) => l.clave === 'GET /solicitudes');
    expect(consultas.map((l) => l.consulta.get('empleadoId'))).toEqual([EMPLEADO, EMPLEADO]);
    expect(consultas.map((l) => l.consulta.get('estado')).sort()).toEqual([
      'EN_REVISION',
      'PAGO_INSTRUIDO',
    ]);
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false);
  });

  it('sin solicitudes en curso no muestra el aviso', async () => {
    const { confirmacion } = await pedirDesactivar({
      'GET /solicitudes': { cuerpo: { datos: [], pagina: 1, tamanoPagina: 1, total: 0 } },
    });
    await waitFor(() => expect(confirmacion.queryByText(/en curso/)).not.toBeInTheDocument());
    expect(confirmacion.getByRole('button', { name: 'Sí, desactivar' })).toBeEnabled();
  });

  it('cancelar no desactiva a nadie', async () => {
    const { llamadas, confirmacion } = await pedirDesactivar();
    fireEvent.click(confirmacion.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false);
  });

  it('confirmar desactiva, avisa y recarga el listado', async () => {
    const { llamadas, confirmacion } = await pedirDesactivar({
      [`DELETE /empleados/${EMPLEADO}`]: { estado: 204 },
    });
    fireEvent.click(confirmacion.getByRole('button', { name: 'Sí, desactivar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Empleado desactivado: Ana Pérez. Su historial se conserva.',
    );
    expect(llamadas.find((l) => l.metodo === 'DELETE')!.ruta).toBe(`/empleados/${EMPLEADO}`);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(listados(llamadas)).toHaveLength(2));
  });

  it('si la API rechaza la desactivación, lo muestra y cierra la confirmación', async () => {
    const { confirmacion } = await pedirDesactivar({
      [`DELETE /empleados/${EMPLEADO}`]: {
        estado: 403,
        cuerpo: { codigo: 'ACCESO_DENEGADO', mensaje: 'Acceso denegado' },
      },
    });
    fireEvent.click(confirmacion.getByRole('button', { name: 'Sí, desactivar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Acceso denegado');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('al desactivar al único de la última página vuelve a la anterior en vez de mostrar una vacía', async () => {
    const llamadas = simularApi({
      'GET /empleados': (_cuerpo, consulta) =>
        consulta.get('pagina') === '2'
          ? { cuerpo: pagina([luis()], { pagina: 2, total: 21 }) }
          : { cuerpo: pagina([ana()], { total: 21 }) },
      [`DELETE /empleados/${OTRO}`]: { estado: 204 },
    });
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Luis Rojas');
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar a Luis Rojas' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Sí, desactivar',
      }),
    );
    await screen.findByText(/Empleado desactivado: Luis Rojas/);
    await waitFor(() => expect(listados(llamadas)).toHaveLength(3));
    expect(listados(llamadas)[2].consulta.get('pagina')).toBe('1');
  });
});

describe('CU-03 RRHH: saldo de un empleado', () => {
  beforeEach(() => iniciarSesionComo('ADMIN_RRHH'));

  // Rutas simuladas de la pantalla de saldo (RRHH); `extra` cambia o agrega respuestas.
  const rutasDeSaldo = (extra: Record<string, Manejador | Respuesta> = {}) => ({
    'GET /empleados': { cuerpo: pagina([ana(), luis()]) },
    [`GET /empleados/${EMPLEADO}/saldos`]: { cuerpo: [saldo] },
    [`GET /empresas/${EMPRESA}/tipos-anticipo`]: { cuerpo: [tipoPrestaciones] },
    ...extra,
  });

  it('muestra garantía, tope, pagado, comprometido y disponible por tipo, con la fecha del cálculo', async () => {
    const llamadas = simularApi(rutasDeSaldo());
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));

    const panel = await screen.findByRole('region', { name: 'Saldo de Ana Pérez' });
    expect(
      await within(panel).findByRole('heading', { name: 'Anticipo de prestaciones sociales' }),
    ).toBeInTheDocument();
    expect(cifra('Garantía acumulada')).toHaveTextContent('Bs. 1.000,00');
    expect(cifra('Tope del anticipo')).toHaveTextContent('Bs. 750,00');
    expect(cifra('Pagado')).toHaveTextContent('Bs. 300,00');
    expect(cifra('Comprometido')).toHaveTextContent('Bs. 0,00');
    expect(cifra('Disponible')).toHaveTextContent('Bs. 450,00');
    expect(
      within(panel).getByText(`Calculado el ${formatoFecha(saldo.fechaCalculo)}.`),
    ).toBeInTheDocument();
    expect(llamadas.map((l) => l.clave)).toEqual(
      expect.arrayContaining([
        `GET /empleados/${EMPLEADO}/saldos`,
        `GET /empresas/${EMPRESA}/tipos-anticipo`,
      ]),
    );
  });

  it('el foco pasa al título del panel y "Cerrar" lo oculta', async () => {
    simularApi(rutasDeSaldo());
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    expect(await screen.findByRole('heading', { name: 'Saldo de Ana Pérez' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('region', { name: 'Saldo de Ana Pérez' })).not.toBeInTheDocument();
  });

  it('cambiar de empleado muestra el saldo del nuevo, no el anterior', async () => {
    simularApi(
      rutasDeSaldo({
        [`GET /empleados/${OTRO}/saldos`]: {
          cuerpo: [{ ...saldo, empleadoId: OTRO, montoDisponible: '75.25' }],
        },
      }),
    );
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    await screen.findByText('Bs. 450,00');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Luis Rojas' }));
    expect(await screen.findByRole('region', { name: 'Saldo de Luis Rojas' })).toBeInTheDocument();
    expect(await screen.findByText('Bs. 75,25')).toBeInTheDocument();
    expect(screen.queryByText('Bs. 450,00')).not.toBeInTheDocument();
  });

  it('un empleado inactivo también muestra su saldo', async () => {
    simularApi(rutasDeSaldo({ 'GET /empleados': { cuerpo: pagina([ana({ activo: false })]) } }));
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    expect(await screen.findByText('Bs. 450,00')).toBeInTheDocument();
  });

  it('si no llegan los nombres de los tipos, igual muestra el saldo', async () => {
    simularApi(
      rutasDeSaldo({
        [`GET /empresas/${EMPRESA}/tipos-anticipo`]: {
          estado: 500,
          cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' },
        },
      }),
    );
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    expect(
      await screen.findByRole('heading', { name: 'Anticipo de prestaciones' }),
    ).toBeInTheDocument();
    expect(cifra('Disponible')).toHaveTextContent('Bs. 450,00');
  });

  it('si el saldo falla, muestra el error', async () => {
    simularApi(
      rutasDeSaldo({
        [`GET /empleados/${EMPLEADO}/saldos`]: {
          estado: 403,
          cuerpo: { codigo: 'ACCESO_DENEGADO', mensaje: 'Acceso denegado' },
        },
      }),
    );
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    const panel = await screen.findByRole('region', { name: 'Saldo de Ana Pérez' });
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Acceso denegado');
  });

  it('sin tipo de prestaciones activo explica por qué no hay saldo', async () => {
    simularApi(rutasDeSaldo({ [`GET /empleados/${EMPLEADO}/saldos`]: { cuerpo: [] } }));
    renderizar();
    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Ver saldo de Ana Pérez' }));
    expect(
      await screen.findByText(
        /Este empleado no tiene saldo de anticipo: la empresa no tiene activo/,
      ),
    ).toBeInTheDocument();
  });
});

describe('CU-03 empleado: sus datos y su saldo', () => {
  // Rutas simuladas de la pantalla del propio empleado.
  const rutasDelEmpleado = (extra: Record<string, Manejador | Respuesta> = {}) => ({
    [`GET /empleados/${EMPLEADO}`]: { cuerpo: ana() },
    [`GET /empleados/${EMPLEADO}/saldos`]: { cuerpo: [saldo] },
    [`GET /empresas/${EMPRESA}/tipos-anticipo`]: { cuerpo: [tipoPrestaciones] },
    ...extra,
  });

  it('ve sus datos y su saldo, y nada de gestión', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi(rutasDelEmpleado());
    renderizar();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mi información' }),
    ).toBeInTheDocument();
    const datos = within(await screen.findByText('Cédula').then((dt) => dt.closest('dl')!));
    expect(datos.getByText('V-20111222')).toBeInTheDocument();
    expect(datos.getByText('Ana Pérez')).toBeInTheDocument();
    expect(datos.getByText('Operaciones')).toBeInTheDocument();
    expect(datos.getByText('Analista')).toBeInTheDocument();
    expect(datos.getByText('Bs. 1.500,50')).toBeInTheDocument();
    expect(datos.getByText(formatoFecha('2023-01-16'))).toBeInTheDocument();
    expect(datos.getByText('Activo', { selector: '.estado' })).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', { name: 'Anticipo de prestaciones sociales' }),
    ).toBeInTheDocument();
    expect(cifra('Disponible')).toHaveTextContent('Bs. 450,00');

    expect(screen.queryByRole('button', { name: /Registrar|Editar|Desactivar/ })).toBeNull();
    // Solo pide lo suyo: nunca el listado de la empresa.
    expect(llamadas.map((l) => l.clave).sort()).toEqual(
      [
        `GET /empleados/${EMPLEADO}`,
        `GET /empleados/${EMPLEADO}/saldos`,
        `GET /empresas/${EMPRESA}/tipos-anticipo`,
      ].sort(),
    );
  });

  it('mientras carga lo avisa', () => {
    iniciarSesionComo('EMPLEADO');
    simularApi(rutasDelEmpleado());
    renderizar();
    expect(screen.getByText('Cargando tus datos…')).toBeInTheDocument();
  });

  it('un empleado inactivo ve su estado', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi(
      rutasDelEmpleado({ [`GET /empleados/${EMPLEADO}`]: { cuerpo: ana({ activo: false }) } }),
    );
    renderizar();
    expect(await screen.findByText('Inactivo', { selector: '.estado' })).toBeInTheDocument();
  });

  it('si la API rechaza la consulta, muestra el error', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      [`GET /empleados/${EMPLEADO}`]: {
        estado: 403,
        cuerpo: { codigo: 'ACCESO_DENEGADO', mensaje: 'Solo puedes consultar tus propios datos' },
      },
    });
    renderizar();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solo puedes consultar tus propios datos',
    );
  });

  it('sin saldo explica que su empresa no tiene activo el anticipo', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi(rutasDelEmpleado({ [`GET /empleados/${EMPLEADO}/saldos`]: { cuerpo: [] } }));
    renderizar();
    expect(
      await screen.findByText(/Todavía no tienes saldo de anticipo: tu empresa no tiene activo/),
    ).toBeInTheDocument();
  });

  it('una cuenta sin empleado vinculado lo dice y no llama a la API', () => {
    iniciarSesionComo('EMPLEADO', null);
    const llamadas = simularApi({});
    renderizar();
    expect(screen.getByText(/Tu cuenta no está vinculada a un empleado/)).toBeInTheDocument();
    expect(llamadas).toHaveLength(0);
  });
});

describe('CU-03 validación del formulario (mismos criterios que la API)', () => {
  // Fecha fija que se inyecta a `validarEmpleado` para que las pruebas de bordes no dependan del día.
  const HOY = '2026-09-30';
  // Valores correctos tal como los teclearía una persona (con mayúsculas y espacios de más, salario con coma).
  const validos = {
    cedula: 'v-12345678',
    nombre: ' Ana Pérez ',
    area: ' Finanzas ',
    cargo: 'Contadora',
    salarioIntegral: '1.500,50',
    fechaIngreso: '2023-01-16',
  };
  // Atajo: valida los datos correctos con los cambios indicados.
  const validar = (cambio: Partial<typeof validos> = {}, cedulaEditable = true) =>
    validarEmpleado({ ...validos, ...cambio }, { hoy: HOY, cedulaEditable });

  it('devuelve los datos listos para enviar: cédula en mayúsculas, textos recortados y salario con punto', () => {
    expect(validar()).toEqual({
      errores: {},
      datos: {
        cedula: 'V-12345678',
        nombre: 'Ana Pérez',
        area: 'Finanzas',
        cargo: 'Contadora',
        salarioIntegral: '1500.50',
        fechaIngreso: '2023-01-16',
      },
    });
  });

  it.each(['V-123456', 'E-123456789', 'e-1234567', ' V-12345678 '])(
    'acepta la cédula %j',
    (cedula) => {
      expect(validar({ cedula }).errores.cedula).toBeUndefined();
    },
  );

  it.each(['', 'V-12345', 'V-1234567890', 'J-12345678', 'V12345678', '12345678', 'V- 12345678'])(
    'rechaza la cédula %j',
    (cedula) => {
      expect(validar({ cedula }).errores.cedula).toBeDefined();
      expect(validar({ cedula }).datos).toBeNull();
    },
  );

  it('en la edición no revisa la cédula', () => {
    expect(validar({ cedula: 'lo que sea' }, false).errores.cedula).toBeUndefined();
  });

  it.each([
    ['nombre', 200],
    ['area', 100],
    ['cargo', 100],
  ] as const)(
    '%s: de 1 a %i caracteres, sin contar los espacios de los extremos',
    (campo, maximo) => {
      expect(validar({ [campo]: 'a'.repeat(maximo) }).errores[campo]).toBeUndefined();
      expect(validar({ [campo]: ` ${'a'.repeat(maximo)} ` }).errores[campo]).toBeUndefined();
      expect(validar({ [campo]: 'a'.repeat(maximo + 1) }).errores[campo]).toMatch(
        /no puede superar/,
      );
      expect(validar({ [campo]: '   ' }).errores[campo]).toMatch(/^Indica/);
    },
  );

  it.each([
    ['1.500,50', '1500.50'],
    ['1500,5', '1500.50'],
    ['1500.50', '1500.50'],
    ['750', '750.00'],
    ['9.999.999.999,99', '9999999999.99'],
  ])('salario %j → %s', (texto, esperado) => {
    expect(validar({ salarioIntegral: texto }).datos?.salarioIntegral).toBe(esperado);
  });

  it.each(['0', '0,00', '-5', 'abc', '1,5,5', '12.345.678.901,00'])(
    'rechaza el salario %j',
    (texto) => {
      expect(validar({ salarioIntegral: texto }).errores.salarioIntegral).toBeDefined();
    },
  );

  it('un salario de más de 10 cifras enteras dice el máximo con el formato de montos', () => {
    expect(validar({ salarioIntegral: '10000000000' }).errores.salarioIntegral).toBe(
      'El salario integral no puede superar Bs. 9.999.999.999,99',
    );
  });

  it.each([
    ['hoy', HOY, undefined],
    ['el primer día aceptado', '1950-01-01', undefined],
    ['un 29 de febrero bisiesto', '2024-02-29', undefined],
    ['mañana', '2026-10-01', 'posterior a hoy'],
    ['antes de 1950', '1949-12-31', 'anterior al 1 de enero de 1950'],
    ['un día que no existe', '2023-02-29', 'fecha real'],
    ['vacía', '', 'Indica la fecha'],
  ])('fecha de ingreso: %s', (_caso, fecha, mensaje) => {
    const error = validar({ fechaIngreso: fecha }).errores.fechaIngreso;
    if (mensaje) expect(error).toContain(mensaje);
    else expect(error).toBeUndefined();
  });

  it('esFechaReal distingue los días que existen de los que no', () => {
    expect(esFechaReal('2024-02-29')).toBe(true);
    expect(esFechaReal('2000-02-29')).toBe(true);
    for (const fecha of [
      '2023-02-29',
      '1900-02-29',
      '2026-13-01',
      '2026-00-10',
      '2026-04-31',
      '30/09/2026',
      '',
    ]) {
      expect(esFechaReal(fecha)).toBe(false);
    }
  });

  describe('errores que devuelve la API', () => {
    it('una cédula repetida (409 DUPLICADO) va junto a la cédula', () => {
      const e = erroresDelServidor(new ErrorDeApi(409, 'DUPLICADO', 'Ya existe esa cédula'));
      expect(e).toEqual({ campos: { cedula: 'Ya existe esa cédula' }, general: null });
    });

    it('los campos de un 400 VALIDACION van junto a su campo; el resto, en el aviso general', () => {
      const e = erroresDelServidor(
        new ErrorDeApi(400, 'VALIDACION', 'Datos de entrada inválidos', [
          { campo: 'nombre', mensaje: 'Indica el nombre' },
          { campo: 'nombre', mensaje: 'Otro mensaje del mismo campo' },
          { campo: 'crearUsuario', mensaje: 'Llega en la iteración 2' },
          { campo: '', mensaje: 'Estos campos no se pueden enviar: activo' },
        ]),
      );
      expect(e.campos).toEqual({ nombre: 'Indica el nombre' });
      expect(e.general).toBe('Llega en la iteración 2 Estos campos no se pueden enviar: activo');
    });

    it('un 400 sin detalles usa el mensaje de la API', () => {
      const e = erroresDelServidor(
        new ErrorDeApi(400, 'VALIDACION', 'Datos de entrada inválidos', []),
      );
      expect(e).toEqual({ campos: {}, general: 'Datos de entrada inválidos' });
    });

    it('cualquier otro error de la API va como aviso general', () => {
      expect(erroresDelServidor(new ErrorDeApi(409, 'EMPLEADO_INACTIVO', 'Está inactivo'))).toEqual(
        {
          campos: {},
          general: 'Está inactivo',
        },
      );
    });

    it('un fallo de conexión no expone detalles técnicos', () => {
      expect(erroresDelServidor(new TypeError('Failed to fetch'))).toEqual({
        campos: {},
        general: 'No se pudo conectar con ALFA',
      });
    });
  });
});
