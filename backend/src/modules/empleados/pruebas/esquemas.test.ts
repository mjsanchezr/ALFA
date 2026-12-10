/**
 * Pruebas de los esquemas de validación de empleados (alta y modificación): cada campo en su borde,
 * con el mensaje que ve la persona.
 *
 * Qué prueba: backend/src/modules/empleados/dominio/esquemas.ts.
 * Diagramas: componentes (33), empleados/pruebas (src > modules > empleados).
 */
import {
  crearEsquemasEmpleado,
  escaparComodines,
  esquemaEmpleadoNuevo,
  esquemaFiltrosEmpleados,
  SALARIO_MAXIMO,
} from '../dominio/esquemas';

/**
 * Validación de la entrada de CU-03: cada campo en su borde, con el mensaje que ve la persona.
 * "Hoy" se inyecta para que los bordes de la fecha de ingreso no dependan del calendario.
 */
const HOY = '2026-09-30';
// Esquemas con la fecha de "hoy" fija.
const { nuevo, cambios } = crearEsquemasEmpleado(() => HOY);

// Cuerpo de alta correcto: los casos le cambian un campo a la vez.
const valido = {
  cedula: 'V-12345678',
  nombre: 'Ana Pérez',
  area: 'Finanzas',
  cargo: 'Contadora',
  salarioIntegral: '1500.00',
  fechaIngreso: '2023-01-16',
};

type Resultado = {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
};

/** Los problemas como los ve la API: { campo, mensaje }. */
const problemas = (r: Resultado) =>
  (r.error?.issues ?? []).map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));

const conCampo = (campo: string, valor: unknown) => ({ ...valido, [campo]: valor });

describe('CU-03 esquema de alta (POST /empleados)', () => {
  it('acepta un empleado válido y lo devuelve limpio', () => {
    const r = nuevo.safeParse({
      cedula: '  v-12345678 ',
      nombre: '  Ana Pérez ',
      area: ' Finanzas  ',
      cargo: '  Contadora ',
      salarioIntegral: '1500.00',
      fechaIngreso: '2023-01-16',
    });
    expect(r.success).toBe(true);
    expect(r.data).toEqual(valido);
  });

  it('ignora los campos que no existen: un empresaId del cuerpo nunca llega al servicio (RN-13)', () => {
    const r = nuevo.safeParse({ ...valido, empresaId: 'otra-empresa', activo: false, id: 'x' });
    expect(r.success).toBe(true);
    expect(r.data).toEqual(valido);
  });

  describe('cédula', () => {
    it.each(['V-123456', 'E-123456789', 'V-12345678', 'E-1234567'])('acepta %s', (cedula) => {
      expect(nuevo.safeParse(conCampo('cedula', cedula)).success).toBe(true);
    });

    it.each([
      ['v-12345678', 'V-12345678'],
      ['e-1234567', 'E-1234567'],
      ['  V-12345678  ', 'V-12345678'],
    ])('recorta y pasa a mayúsculas: "%s" → "%s"', (entrada, salida) => {
      expect(nuevo.parse(conCampo('cedula', entrada)).cedula).toBe(salida);
    });

    it.each([
      ['5 dígitos', 'V-12345'],
      ['10 dígitos', 'V-1234567890'],
      ['letra J', 'J-12345678'],
      ['sin guion', 'V12345678'],
      ['letra entre los dígitos', 'V-12345A78'],
      ['solo números', '12345678'],
      ['espacio tras el guion', 'V- 12345678'],
      ['dos letras', 'VE-12345678'],
      ['vacía', ''],
      ['solo espacios', '   '],
      ['dígitos de otro alfabeto', 'V-١٢٣٤٥٦٧٨'],
    ])('rechaza una cédula con %s', (_caso, cedula) => {
      const p = problemas(nuevo.safeParse(conCampo('cedula', cedula)));
      expect(p).toHaveLength(1);
      expect(p[0].campo).toBe('cedula');
      expect(p[0].mensaje).toMatch(/formato V-12345678 o E-12345678/);
    });

    it('pide la cédula si falta y avisa si no es texto', () => {
      const { cedula: _quitada, ...sinCedula } = valido;
      expect(problemas(nuevo.safeParse(sinCedula))).toEqual([
        { campo: 'cedula', mensaje: 'Indica la cédula' },
      ]);
      expect(problemas(nuevo.safeParse(conCampo('cedula', 12345678)))).toEqual([
        { campo: 'cedula', mensaje: 'Debe ser un texto' },
      ]);
    });
  });

  describe.each([
    ['nombre', 200, 'Indica el nombre', 'El nombre no puede superar los 200 caracteres'],
    ['area', 100, 'Indica el área', 'El área no puede superar los 100 caracteres'],
    ['cargo', 100, 'Indica el cargo', 'El cargo no puede superar los 100 caracteres'],
  ])('%s', (campo, maximo, falta, demasiado) => {
    it(`acepta de 1 a ${maximo} caracteres`, () => {
      expect(nuevo.safeParse(conCampo(campo, 'a')).success).toBe(true);
      expect(nuevo.safeParse(conCampo(campo, 'a'.repeat(maximo))).success).toBe(true);
    });

    it(`rechaza más de ${maximo} caracteres`, () => {
      expect(problemas(nuevo.safeParse(conCampo(campo, 'a'.repeat(maximo + 1))))).toEqual([
        { campo, mensaje: demasiado },
      ]);
    });

    it('cuenta el largo después de recortar los espacios', () => {
      const r = nuevo.parse(conCampo(campo, ` ${'a'.repeat(maximo)} `));
      expect(r[campo as 'nombre']).toBe('a'.repeat(maximo));
    });

    it.each([[''], ['   ']])('rechaza el texto vacío (%j)', (vacio) => {
      expect(problemas(nuevo.safeParse(conCampo(campo, vacio)))).toEqual([
        { campo, mensaje: falta },
      ]);
    });

    it('pide el campo si falta y avisa si no es texto', () => {
      const sinCampo = { ...valido } as Record<string, unknown>;
      delete sinCampo[campo];
      expect(problemas(nuevo.safeParse(sinCampo))).toEqual([{ campo, mensaje: falta }]);
      expect(problemas(nuevo.safeParse(conCampo(campo, 7)))).toEqual([
        { campo, mensaje: 'Debe ser un texto' },
      ]);
    });
  });

  describe('salario integral', () => {
    it.each(['0.01', '1500.00', '400.00', '9999999999.99', '0400.00', '1.10'])(
      'acepta %s',
      (salario) => {
        expect(nuevo.safeParse(conCampo('salarioIntegral', salario)).success).toBe(true);
      },
    );

    it('lo conserva como texto, sin pasar por un número', () => {
      expect(nuevo.parse(conCampo('salarioIntegral', '9999999999.99')).salarioIntegral).toBe(
        '9999999999.99',
      );
    });

    it.each([
      ['sin decimales', '1500'],
      ['un decimal', '1500.5'],
      ['tres decimales', '1500.123'],
      ['negativo', '-1.00'],
      ['con signo más', '+1.00'],
      ['con separador de miles', '1,500.00'],
      ['con coma decimal', '1500,00'],
      ['notación científica', '1e3.00'],
      ['con espacio al inicio', ' 1500.00'],
      ['con espacio al final', '1500.00 '],
      ['sin parte entera', '.50'],
      ['vacío', ''],
      ['letras', 'abc'],
    ])('rechaza un salario %s con el formato esperado', (_caso, salario) => {
      expect(problemas(nuevo.safeParse(conCampo('salarioIntegral', salario)))).toEqual([
        {
          campo: 'salarioIntegral',
          mensaje: 'El salario integral debe tener dos decimales, por ejemplo "1500.00"',
        },
      ]);
    });

    it.each([['0.00'], ['0000000000.00']])('rechaza el cero (%s)', (salario) => {
      expect(problemas(nuevo.safeParse(conCampo('salarioIntegral', salario)))).toEqual([
        { campo: 'salarioIntegral', mensaje: 'El salario integral debe ser mayor que cero' },
      ]);
    });

    it('rechaza más de 10 cifras enteras con un mensaje que dice el máximo', () => {
      expect(SALARIO_MAXIMO).toBe('9999999999.99');
      expect(problemas(nuevo.safeParse(conCampo('salarioIntegral', '10000000000.00')))).toEqual([
        {
          campo: 'salarioIntegral',
          mensaje: 'El salario integral no puede superar 9999999999.99',
        },
      ]);
    });

    it('pide el salario si falta y avisa si no es texto', () => {
      const { salarioIntegral: _quitado, ...sinSalario } = valido;
      expect(problemas(nuevo.safeParse(sinSalario))).toEqual([
        { campo: 'salarioIntegral', mensaje: 'Indica el salario integral' },
      ]);
      expect(problemas(nuevo.safeParse(conCampo('salarioIntegral', 1500)))).toEqual([
        { campo: 'salarioIntegral', mensaje: 'Debe ser un texto' },
      ]);
    });
  });

  describe('fecha de ingreso', () => {
    it.each([
      ['hoy', HOY],
      ['el primer día aceptado', '1950-01-01'],
      ['un 29 de febrero bisiesto', '2024-02-29'],
      ['un 29 de febrero del año 2000 (divisible entre 400)', '2000-02-29'],
      ['ayer', '2026-09-29'],
    ])('acepta %s', (_caso, fecha) => {
      expect(nuevo.safeParse(conCampo('fechaIngreso', fecha)).success).toBe(true);
    });

    it('rechaza mañana: no puede ser posterior a hoy', () => {
      expect(problemas(nuevo.safeParse(conCampo('fechaIngreso', '2026-10-01')))).toEqual([
        { campo: 'fechaIngreso', mensaje: 'La fecha de ingreso no puede ser posterior a hoy' },
      ]);
    });

    it('rechaza el día anterior a 1950-01-01', () => {
      expect(problemas(nuevo.safeParse(conCampo('fechaIngreso', '1949-12-31')))).toEqual([
        {
          campo: 'fechaIngreso',
          mensaje: 'La fecha de ingreso no puede ser anterior al 1 de enero de 1950',
        },
      ]);
    });

    it.each([
      ['un 29 de febrero que no existe', '2023-02-29'],
      ['1900 no fue bisiesto', '1900-02-29'],
      ['un mes 13', '2026-13-01'],
      ['un mes 0', '2026-00-10'],
      ['un día 0', '2026-05-00'],
      ['el 31 de un mes de 30 días', '2026-04-31'],
      ['otro formato', '30/09/2026'],
      ['sin ceros', '2026-9-3'],
      ['con hora', '2026-09-30T00:00:00Z'],
      ['con espacios', ' 2026-09-30'],
      ['vacía', ''],
      ['texto', 'ayer'],
    ])('rechaza %s', (_caso, fecha) => {
      expect(problemas(nuevo.safeParse(conCampo('fechaIngreso', fecha)))).toEqual([
        {
          campo: 'fechaIngreso',
          mensaje: 'La fecha de ingreso debe ser una fecha real con formato AAAA-MM-DD',
        },
      ]);
    });

    it('pide la fecha si falta y avisa si no es texto', () => {
      const { fechaIngreso: _quitada, ...sinFecha } = valido;
      expect(problemas(nuevo.safeParse(sinFecha))).toEqual([
        { campo: 'fechaIngreso', mensaje: 'Indica la fecha de ingreso' },
      ]);
      expect(problemas(nuevo.safeParse(conCampo('fechaIngreso', 20260930)))).toEqual([
        { campo: 'fechaIngreso', mensaje: 'Debe ser un texto' },
      ]);
    });

    it('"hoy" se evalúa al validar, no al crear el esquema', () => {
      let hoy = '2026-09-30';
      const esquema = crearEsquemasEmpleado(() => hoy).nuevo;
      expect(esquema.safeParse(conCampo('fechaIngreso', '2026-10-01')).success).toBe(false);
      hoy = '2026-10-01';
      expect(esquema.safeParse(conCampo('fechaIngreso', '2026-10-01')).success).toBe(true);
    });

    describe('con el esquema por defecto', () => {
      afterEach(() => jest.useRealTimers());

      it('"hoy" es el de Caracas, no el de UTC (a las 22:00 en Caracas ya es mañana en UTC)', () => {
        // 02:00 UTC del 1-oct = 22:00 del 30-sep en Caracas.
        jest.useFakeTimers({ now: new Date('2026-10-01T02:00:00Z') });
        expect(esquemaEmpleadoNuevo.safeParse(conCampo('fechaIngreso', '2026-09-30')).success).toBe(
          true,
        );
        expect(esquemaEmpleadoNuevo.safeParse(conCampo('fechaIngreso', '2026-10-01')).success).toBe(
          false,
        );
      });
    });
  });

  describe('crearUsuario (llega en la iteración 2)', () => {
    it.each([
      ['un objeto', { email: 'ana@empresa.com' }],
      ['un objeto vacío', {}],
      ['null', null],
      ['un texto', 'ana@empresa.com'],
      ['falso', false],
    ])('no se ignora en silencio: %s da un error con un mensaje claro', (_caso, crearUsuario) => {
      const p = problemas(nuevo.safeParse({ ...valido, crearUsuario }));
      expect(p).toHaveLength(1);
      expect(p[0].campo).toBe('crearUsuario');
      expect(p[0].mensaje).toContain('iteración 2');
      expect(p[0].mensaje).toContain('Usuarios de la empresa');
    });

    it('sin crearUsuario no hay problema', () => {
      expect(nuevo.safeParse(valido).success).toBe(true);
    });
  });

  it('informa un problema por cada campo inválido, todos a la vez', () => {
    const p = problemas(
      nuevo.safeParse({
        cedula: 'x',
        nombre: '',
        area: '',
        cargo: '',
        salarioIntegral: '-1',
        fechaIngreso: 'ayer',
      }),
    );
    expect(p.map((x) => x.campo).sort()).toEqual([
      'area',
      'cargo',
      'cedula',
      'fechaIngreso',
      'nombre',
      'salarioIntegral',
    ]);
  });

  it.each([[null], [undefined], ['texto'], [[]], [42]])(
    'si el cuerpo no es un objeto (%j) lo dice en español',
    (cuerpo) => {
      expect(problemas(nuevo.safeParse(cuerpo))).toEqual([
        { campo: '', mensaje: 'Envía los datos como un objeto JSON' },
      ]);
    },
  );
});

describe('CU-03 esquema de modificación (PUT /empleados/{id})', () => {
  it('acepta un solo campo y no exige los demás', () => {
    expect(cambios.parse({ cargo: '  Gerente ' })).toEqual({ cargo: 'Gerente' });
    expect(cambios.parse({ salarioIntegral: '2000.00' })).toEqual({ salarioIntegral: '2000.00' });
    expect(cambios.parse({ fechaIngreso: '2024-02-29' })).toEqual({ fechaIngreso: '2024-02-29' });
  });

  it('acepta todos los campos editables a la vez', () => {
    const { cedula: _cedula, ...editables } = valido;
    expect(cambios.parse(editables)).toEqual(editables);
  });

  it('exige al menos un campo', () => {
    const esperado = [{ campo: '', mensaje: 'Indica al menos un dato para modificar' }];
    expect(problemas(cambios.safeParse({}))).toEqual(esperado);
    expect(problemas(cambios.safeParse({ nombre: undefined }))).toEqual(esperado);
  });

  it('la cédula no se edita: se rechaza con un mensaje claro y el campo', () => {
    expect(problemas(cambios.safeParse({ cedula: 'V-12345678' }))).toEqual([
      { campo: 'cedula', mensaje: 'La cédula no se puede modificar' },
    ]);
    expect(problemas(cambios.safeParse({ nombre: 'Ana', cedula: 'V-87654321' }))).toEqual([
      { campo: 'cedula', mensaje: 'La cédula no se puede modificar' },
    ]);
  });

  it('es estricto: rechaza los campos que no se pueden enviar y los nombra', () => {
    const p = problemas(cambios.safeParse({ nombre: 'Ana', activo: false, empresaId: 'x' }));
    expect(p).toEqual([
      { campo: '', mensaje: 'Estos campos no se pueden enviar: activo, empresaId' },
    ]);
  });

  it('crearUsuario tampoco es un campo de la modificación', () => {
    expect(cambios.safeParse({ nombre: 'Ana', crearUsuario: { email: 'a@b.co' } }).success).toBe(
      false,
    );
  });

  it.each([
    ['nombre', '', 'Indica el nombre'],
    ['nombre', 'a'.repeat(201), 'El nombre no puede superar los 200 caracteres'],
    ['area', '  ', 'Indica el área'],
    ['area', 'a'.repeat(101), 'El área no puede superar los 100 caracteres'],
    ['cargo', '', 'Indica el cargo'],
    ['cargo', 'a'.repeat(101), 'El cargo no puede superar los 100 caracteres'],
    [
      'salarioIntegral',
      '1500',
      'El salario integral debe tener dos decimales, por ejemplo "1500.00"',
    ],
    ['salarioIntegral', '0.00', 'El salario integral debe ser mayor que cero'],
    ['salarioIntegral', '10000000000.00', 'El salario integral no puede superar 9999999999.99'],
    [
      'fechaIngreso',
      '2023-02-29',
      'La fecha de ingreso debe ser una fecha real con formato AAAA-MM-DD',
    ],
    ['fechaIngreso', '2026-10-01', 'La fecha de ingreso no puede ser posterior a hoy'],
    [
      'fechaIngreso',
      '1949-12-31',
      'La fecha de ingreso no puede ser anterior al 1 de enero de 1950',
    ],
  ])('valida %s con las mismas reglas del alta: %j', (campo, valor, mensaje) => {
    expect(problemas(cambios.safeParse({ [campo]: valor }))).toEqual([{ campo, mensaje }]);
  });

  it('un campo que viene pero no es texto se rechaza', () => {
    expect(problemas(cambios.safeParse({ nombre: 5 }))).toEqual([
      { campo: 'nombre', mensaje: 'Debe ser un texto' },
    ]);
  });

  it.each([[null], [undefined], ['texto'], [[]]])(
    'si el cuerpo no es un objeto (%j) lo dice en español',
    (cuerpo) => {
      expect(problemas(cambios.safeParse(cuerpo))).toEqual([
        { campo: '', mensaje: 'Envía los datos como un objeto JSON' },
      ]);
    },
  );
});

describe('CU-03 filtros del listado (GET /empleados)', () => {
  const filtros = (query: Record<string, unknown>) => esquemaFiltrosEmpleados.safeParse(query);

  it('sin filtros no filtra nada', () => {
    expect(filtros({}).data).toEqual({});
  });

  it('ignora los demás parámetros de la URL (la paginación se lee aparte)', () => {
    expect(filtros({ pagina: '2', tamanoPagina: '10', otro: 'x' }).data).toEqual({});
  });

  it('recorta la búsqueda y el área', () => {
    expect(filtros({ buscar: '  ana  ', area: ' Finanzas ' }).data).toEqual({
      buscar: 'ana',
      area: 'Finanzas',
    });
  });

  it.each([[''], ['   ']])('un texto vacío (%j) equivale a no filtrar', (vacio) => {
    const r = filtros({ buscar: vacio, area: vacio });
    expect(r.success).toBe(true);
    expect(r.data?.buscar).toBeUndefined();
    expect(r.data?.area).toBeUndefined();
  });

  it('acepta hasta 100 caracteres y rechaza más', () => {
    expect(filtros({ buscar: 'a'.repeat(100) }).success).toBe(true);
    expect(problemas(filtros({ buscar: 'a'.repeat(101) }))).toEqual([
      { campo: 'buscar', mensaje: 'La búsqueda no puede superar los 100 caracteres' },
    ]);
    expect(problemas(filtros({ area: 'a'.repeat(101) }))).toEqual([
      { campo: 'area', mensaje: 'El área no puede superar los 100 caracteres' },
    ]);
  });

  it('un parámetro repetido (?buscar=a&buscar=b) se rechaza', () => {
    expect(problemas(filtros({ buscar: ['a', 'b'] }))).toEqual([
      { campo: 'buscar', mensaje: 'Debe ser un texto' },
    ]);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('activo=%s', (texto, valor) => {
    expect(filtros({ activo: texto }).data).toEqual({ activo: valor });
  });

  it.each([['TRUE'], ['1'], ['si'], ['']])('activo=%j se rechaza', (activo) => {
    expect(problemas(filtros({ activo }))).toEqual([
      { campo: 'activo', mensaje: 'El filtro "activo" debe ser true o false' },
    ]);
  });
});

describe('CU-03 escape de comodines de LIKE', () => {
  it.each([
    ['100%', '100\\%'],
    ['a_b', 'a\\_b'],
    ['a\\b', 'a\\\\b'],
    ['%_\\', '\\%\\_\\\\'],
    ['\\%', '\\\\\\%'],
    ['%%__', '\\%\\%\\_\\_'],
    ['sin comodines', 'sin comodines'],
    ['V-12345678', 'V-12345678'],
    ['', ''],
  ])('"%s" → "%s"', (entrada, salida) => {
    expect(escaparComodines(entrada)).toBe(salida);
  });
});
