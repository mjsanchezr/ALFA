/**
 * Pruebas de CU-01 Solicitudes en el navegador: formato de montos y las pantallas de lista, nueva
 * solicitud y detalle con las acciones de cada rol (EMPLEADO, ADMIN_RRHH, TESORERIA) según el estado de
 * la solicitud. La API se simula con un `fetch` falso (`simularApi`); no hay servidor ni base de datos.
 *
 * Qué prueba: shared/src/index.ts, frontend/src/App.tsx,
 *   frontend/src/modules/solicitudes/formato.ts.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Rol, SolicitudDeAnticipo, Usuario } from '@alfa/shared';
import { App } from '../../../App';
import { formatoMonto, normalizarMonto } from '../formato';

// Ids fijos para los datos de prueba.
const EMPRESA = '11111111-1111-4111-8111-111111111111';
const EMPLEADO = 'eeeeeeee-0000-4000-8000-000000000001';
const SOLICITUD = '5a1c2e9b-7d41-4c1e-9a63-2f0b8f1d4c11';
const TIPO = 'aaaaaaaa-0000-4000-8000-000000000001';

/** Deja una sesión guardada (token y usuario) como si la persona hubiera iniciado sesión con ese rol. Solo el rol EMPLEADO tiene `empleadoId`. */
function iniciarSesionComo(rol: Rol) {
  const usuario: Usuario = {
    id: 'cccccccc-0000-4000-8000-000000000001',
    empresaId: EMPRESA,
    empleadoId: rol === 'EMPLEADO' ? EMPLEADO : null,
    email: 'prueba@alfa.demo',
    rol,
    activo: true,
  };
  sessionStorage.setItem('alfa.token', 'token-de-prueba');
  sessionStorage.setItem('alfa.usuario', JSON.stringify(usuario));
}

/** Solicitud de ejemplo EN_REVISION (900 solicitados, 750 aprobables); `cambios` sobreescribe campos. */
const solicitudBase = (cambios: Partial<SolicitudDeAnticipo> = {}) => ({
  id: SOLICITUD,
  empresaId: EMPRESA,
  empleadoId: EMPLEADO,
  tipoId: TIPO,
  causal: 'SALUD',
  montoSolicitado: '900.00',
  montoAprobable: '750.00',
  estado: 'EN_REVISION',
  motivoRechazo: null,
  fechaCreacion: '2026-10-01T14:00:00.000Z',
  fechaActualizacion: '2026-10-01T14:00:00.000Z',
  soportes: [],
  instruccionPago: null,
  empleado: { id: EMPLEADO, nombre: 'Ana Pérez', cedula: 'V-20111222', area: 'Operaciones' },
  ...cambios,
});

// Respuesta simulada (código HTTP, 200 por defecto, y cuerpo JSON) y mapa de "MÉTODO /ruta" a su respuesta.
type Respuesta = { estado?: number; cuerpo?: unknown };
type Rutas = Record<string, (cuerpo: unknown) => Respuesta>;

/** fetch falso: responde según "MÉTODO /ruta" y guarda lo que recibió. */
function simularApi(rutas: Rutas) {
  const llamadas: { clave: string; cuerpo: unknown }[] = [];
  const fetchFalso = vi.fn(async (url: string, init: RequestInit = {}) => {
    const clave = `${init.method ?? 'GET'} ${url.replace(/^\/api/, '').split('?')[0]}`;
    const cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : (init.body ?? undefined);
    llamadas.push({ clave, cuerpo });
    const manejador = rutas[clave];
    const r = manejador
      ? manejador(cuerpo)
      : { estado: 404, cuerpo: { codigo: 'NO', mensaje: clave } };
    return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
      status: r.estado ?? 200,
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return llamadas;
}

/** Muestra la aplicación completa en la ruta indicada. */
const renderizar = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

// Cada prueba parte sin sesión y sin `fetch` simulado.
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('formato de montos', () => {
  it('muestra montos venezolanos sin perder céntimos', () => {
    expect(formatoMonto('1234567.50')).toBe('Bs. 1.234.567,50');
    expect(formatoMonto(null)).toBe('—');
  });

  it.each([
    ['1.500,50', '1500.50'],
    ['1500,5', '1500.50'],
    ['1500.50', '1500.50'],
    ['750', '750.00'],
    ['0', null],
    ['abc', null],
    ['-5', null],
  ])('normaliza "%s"', (entrada, salida) => {
    expect(normalizarMonto(entrada)).toBe(salida);
  });
});

describe('CU-01 pantallas de solicitudes', () => {
  it('sin sesión lleva al inicio de sesión', () => {
    const llamadas = simularApi({});
    renderizar('/solicitudes');
    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(llamadas).toHaveLength(0);
  });

  it('el empleado ve su historial y el botón de nueva solicitud', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      'GET /solicitudes': () => ({
        cuerpo: {
          datos: [solicitudBase({ empleado: undefined })],
          pagina: 1,
          tamanoPagina: 20,
          total: 1,
        },
      }),
    });
    renderizar('/solicitudes');
    expect(await screen.findByText('En revisión', { selector: '.estado' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mis solicitudes' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Nueva solicitud' }),
    ).toHaveAttribute('href', '/solicitudes/nueva');
    expect(screen.getByText('Bs. 750,00')).toBeInTheDocument();
    expect(screen.queryByText(/Ana Pérez/)).not.toBeInTheDocument();
  });

  it('RRHH abre su bandeja filtrada por "Por revisar" y ve al empleado', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({
      'GET /solicitudes': () => ({
        cuerpo: { datos: [solicitudBase()], pagina: 1, tamanoPagina: 20, total: 1 },
      }),
    });
    renderizar('/solicitudes');
    expect(await screen.findByText(/Ana Pérez/)).toBeInTheDocument();
    const fetchFalso = vi.mocked(fetch);
    expect(String(fetchFalso.mock.calls[0][0])).toContain('estado=EN_REVISION');
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    await waitFor(() => expect(llamadas).toHaveLength(2));
    expect(String(fetchFalso.mock.calls[1][0])).not.toContain('estado=');
  });

  it('la planilla crea el borrador y muestra el monto ajustado (RN-04)', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      [`GET /empresas/${EMPRESA}/tipos-anticipo`]: () => ({
        cuerpo: [
          {
            id: TIPO,
            empresaId: EMPRESA,
            codigo: 'PRESTACIONES',
            nombre: 'Anticipo de prestaciones sociales',
            causalesPermitidas: ['VIVIENDA', 'SALUD'],
            soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
            activo: true,
          },
        ],
      }),
      'POST /solicitudes': () => ({
        estado: 201,
        cuerpo: {
          ...solicitudBase({ estado: 'BORRADOR' }),
          saldo: { tope: '750.00', montoDisponible: '750.00' },
          montoAjustado: true,
        },
      }),
      [`GET /solicitudes/${SOLICITUD}`]: () => ({
        cuerpo: solicitudBase({ estado: 'BORRADOR' }),
      }),
    });
    renderizar('/solicitudes/nueva');
    await screen.findByRole('option', { name: 'Anticipo de prestaciones sociales' });
    fireEvent.change(screen.getByLabelText('Causal'), { target: { value: 'SALUD' } });
    fireEvent.change(screen.getByLabelText('Monto solicitado (Bs.)'), {
      target: { value: '900,00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));

    expect(await screen.findByText(/se ajusta a/)).toBeInTheDocument();
    expect(llamadas.find((l) => l.clave === 'POST /solicitudes')?.cuerpo).toEqual({
      tipoId: TIPO,
      causal: 'SALUD',
      montoSolicitado: '900.00',
    });
    expect(screen.getByText('Saldo disponible')).toBeInTheDocument();
  });

  it('avisa si falta el consentimiento de datos', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      [`GET /empresas/${EMPRESA}/tipos-anticipo`]: () => ({
        cuerpo: [
          {
            id: TIPO,
            codigo: 'PRESTACIONES',
            nombre: 'Prestaciones',
            causalesPermitidas: ['SALUD'],
            activo: true,
          },
        ],
      }),
      'POST /solicitudes': () => ({
        estado: 403,
        cuerpo: { codigo: 'CONSENTIMIENTO_REQUERIDO', mensaje: 'Debes aceptar la política' },
      }),
    });
    renderizar('/solicitudes/nueva');
    await screen.findByRole('option', { name: 'Prestaciones' });
    fireEvent.change(screen.getByLabelText('Causal'), { target: { value: 'SALUD' } });
    fireEvent.change(screen.getByLabelText('Monto solicitado (Bs.)'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));
    expect(
      await screen.findByRole('link', { name: 'Aceptar la política de datos' }),
    ).toBeInTheDocument();
  });

  it('en borrador, el empleado envía, confirma y ve qué soporte falta', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({ cuerpo: solicitudBase({ estado: 'BORRADOR' }) }),
      [`POST /solicitudes/${SOLICITUD}/enviar`]: () => ({
        estado: 422,
        cuerpo: { codigo: 'SOPORTES_INCOMPLETOS', mensaje: 'Falta adjuntar: PRESUPUESTO' },
      }),
    });
    renderizar(`/solicitudes/${SOLICITUD}`);
    expect(await screen.findByLabelText('Archivo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, enviar' }));
    expect(await screen.findByText('Falta adjuntar: PRESUPUESTO')).toBeInTheDocument();
    // Se vuelve a los botones del borrador para adjuntar lo que falta y reintentar.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeEnabled();
  });

  describe('confirmar antes de enviar o descartar el borrador', () => {
    // Soporte ya adjunto al borrador, para verlo en el resumen.
    const presupuesto = {
      id: 's1',
      solicitudId: SOLICITUD,
      tipo: 'PRESUPUESTO' as const,
      nombreArchivo: 'presupuesto.pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 2048,
      hash: 'x',
      fechaCarga: '2026-10-01T14:00:00.000Z',
    };

    /** Borrador con un presupuesto; la API responde también los tipos de la empresa, enviar y cancelar. */
    function abrirBorrador() {
      const llamadas = simularApi({
        [`GET /solicitudes/${SOLICITUD}`]: () => ({
          cuerpo: solicitudBase({ estado: 'BORRADOR', soportes: [presupuesto] }),
        }),
        [`GET /empresas/${EMPRESA}/tipos-anticipo`]: () => ({
          cuerpo: [
            {
              id: TIPO,
              empresaId: EMPRESA,
              codigo: 'PRESTACIONES',
              nombre: 'Anticipo de prestaciones sociales',
              causalesPermitidas: ['VIVIENDA', 'SALUD'],
              soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
              activo: true,
            },
          ],
        }),
        [`POST /solicitudes/${SOLICITUD}/enviar`]: () => ({
          cuerpo: solicitudBase({ soportes: [presupuesto] }),
        }),
        [`POST /solicitudes/${SOLICITUD}/cancelar`]: () => ({
          cuerpo: solicitudBase({ estado: 'CANCELADA', soportes: [presupuesto] }),
        }),
      });
      iniciarSesionComo('EMPLEADO');
      renderizar(`/solicitudes/${SOLICITUD}`);
      return llamadas;
    }

    /** Cuántas veces se llamó a un endpoint (por ejemplo, `POST .../enviar`). */
    const vecesQueSeLlamo = (llamadas: { clave: string }[], clave: string) =>
      llamadas.filter((l) => l.clave === clave).length;

    it('«Enviar solicitud» muestra el resumen con tipo, causal, montos y soportes, sin llamar a la API', async () => {
      const llamadas = abrirBorrador();
      fireEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }));

      const resumen = within(
        await screen.findByRole('alertdialog', { name: '¿Enviar la solicitud a RRHH?' }),
      );
      await waitFor(() =>
        expect(resumen.getByText('Tipo de anticipo').nextElementSibling).toHaveTextContent(
          'Anticipo de prestaciones sociales',
        ),
      );
      expect(resumen.getByText('Causal').nextElementSibling).toHaveTextContent(
        'Atención médica y hospitalaria',
      );
      expect(resumen.getByText('Monto solicitado').nextElementSibling).toHaveTextContent(
        'Bs. 900,00',
      );
      expect(resumen.getByText('Monto aprobable').nextElementSibling).toHaveTextContent(
        'Bs. 750,00',
      );
      expect(resumen.getByText('Soportes adjuntos').nextElementSibling).toHaveTextContent(
        'Presupuesto: presupuesto.pdf',
      );
      expect(resumen.getByRole('button', { name: 'Sí, enviar' })).toHaveFocus();
      expect(resumen.getByRole('button', { name: 'Corregir' })).toBeInTheDocument();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/enviar`)).toBe(0);
    });

    it('«Corregir» vuelve al borrador con el monto escrito, sin enviar', async () => {
      const llamadas = abrirBorrador();
      fireEvent.change(await screen.findByLabelText('Monto solicitado (Bs.)'), {
        target: { value: '800,00' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Corregir' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Monto solicitado (Bs.)')).toHaveValue('800,00');
      expect(screen.getByLabelText('Monto solicitado (Bs.)')).toHaveFocus();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/enviar`)).toBe(0);
    });

    it('«Sí, enviar» pasa la solicitud a RRHH', async () => {
      const llamadas = abrirBorrador();
      fireEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Sí, enviar' }));

      expect(await screen.findByText('Solicitud enviada a RRHH')).toBeInTheDocument();
      expect(screen.getByText('En revisión', { selector: '.estado' })).toBeInTheDocument();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/enviar`)).toBe(1);
    });

    it('«Descartar borrador» pide confirmar: «No» no cancela y «Sí, descartar» sí', async () => {
      const llamadas = abrirBorrador();
      fireEvent.click(await screen.findByRole('button', { name: 'Descartar borrador' }));
      let confirmacion = within(
        await screen.findByRole('alertdialog', { name: '¿Descartar este borrador?' }),
      );
      expect(confirmacion.getByRole('button', { name: 'Sí, descartar' })).toHaveFocus();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/cancelar`)).toBe(0);

      fireEvent.click(confirmacion.getByRole('button', { name: 'No' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Descartar borrador' })).toHaveFocus();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/cancelar`)).toBe(0);

      fireEvent.click(screen.getByRole('button', { name: 'Descartar borrador' }));
      confirmacion = within(
        await screen.findByRole('alertdialog', { name: '¿Descartar este borrador?' }),
      );
      fireEvent.click(confirmacion.getByRole('button', { name: 'Sí, descartar' }));
      expect(await screen.findByText('Borrador cancelado')).toBeInTheDocument();
      expect(vecesQueSeLlamo(llamadas, `POST /solicitudes/${SOLICITUD}/cancelar`)).toBe(1);
    });
  });

  it('RRHH aprueba eligiendo el canal y rechaza con motivo', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    const llamadas = simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({ cuerpo: solicitudBase() }),
      [`PATCH /solicitudes/${SOLICITUD}/decision`]: (cuerpo) => ({
        cuerpo: solicitudBase({
          estado:
            (cuerpo as { decision: string }).decision === 'APROBAR'
              ? 'PAGO_INSTRUIDO'
              : 'RECHAZADA',
        }),
      }),
    });
    renderizar(`/solicitudes/${SOLICITUD}`);
    fireEvent.change(await screen.findByLabelText('Canal de pago'), {
      target: { value: 'FIDEICOMISO' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Aprobar por Bs\. 750,00/ }));
    expect(await screen.findByText(/se emitió la instrucción de pago/)).toBeInTheDocument();
    expect(llamadas.find((l) => l.clave.startsWith('PATCH'))?.cuerpo).toEqual({
      decision: 'APROBAR',
      canalPago: 'FIDEICOMISO',
    });
  });

  it('Tesorería confirma el pago con referencia y fecha', async () => {
    iniciarSesionComo('TESORERIA');
    const instruccion = {
      id: 'i1',
      solicitudId: SOLICITUD,
      monto: '750.00',
      canal: 'CONTABILIDAD' as const,
      fechaEmision: '2026-10-01T15:00:00.000Z',
      referenciaPago: null,
      fechaConfirmacion: null,
      incidencia: null,
    };
    const llamadas = simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({
        cuerpo: solicitudBase({ estado: 'PAGO_INSTRUIDO', instruccionPago: instruccion }),
      }),
      [`POST /solicitudes/${SOLICITUD}/confirmacion-pago`]: () => ({
        cuerpo: solicitudBase({
          estado: 'PAGADA',
          instruccionPago: {
            ...instruccion,
            referenciaPago: 'REF-1',
            fechaConfirmacion: '2026-10-02',
          },
        }),
      }),
    });
    renderizar(`/solicitudes/${SOLICITUD}`);
    fireEvent.change(await screen.findByLabelText('Referencia del pago'), {
      target: { value: 'REF-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' }));
    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument();
    const cuerpo = llamadas.find((l) => l.clave.endsWith('/confirmacion-pago'))?.cuerpo;
    expect(cuerpo).toMatchObject({ resultado: 'PAGADO', referenciaPago: 'REF-1' });
    expect(screen.getByText('Pagada', { selector: '.estado' })).toBeInTheDocument();
  });

  it('el recorrido muestra cada paso con su fecha y cuánto tardó', async () => {
    iniciarSesionComo('ADMIN_RRHH');
    simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({
        cuerpo: solicitudBase({
          estado: 'PAGO_INSTRUIDO',
          fechaEnvio: '2026-10-01T14:30:00.000Z',
          fechaDecision: '2026-10-01T20:30:00.000Z',
          fechaPago: null,
        }),
      }),
    });
    renderizar(`/solicitudes/${SOLICITUD}`);
    const recorrido = within(
      await screen.findByRole('region', { name: 'Recorrido de la solicitud' }),
    );
    expect(recorrido.getByText('Creada por el trabajador')).toBeInTheDocument();
    expect(recorrido.getByText('Aprobada por RRHH')).toBeInTheDocument();
    expect(recorrido.getByText('· en 6 h')).toBeInTheDocument();
    expect(recorrido.getByText('Pago registrado por Tesorería').closest('li')).toHaveClass(
      'paso-pendiente',
    );
    expect(recorrido.getByText('Pendiente')).toBeInTheDocument();
  });

  it('cuando está pagada, el empleado descarga la constancia', async () => {
    iniciarSesionComo('EMPLEADO');
    const llamadas = simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({
        cuerpo: solicitudBase({
          estado: 'PAGADA',
          instruccionPago: {
            id: 'i1',
            solicitudId: SOLICITUD,
            monto: '750.00',
            canal: 'CONTABILIDAD',
            fechaEmision: '2026-10-01T15:00:00.000Z',
            referenciaPago: 'REF-1',
            fechaConfirmacion: '2026-10-02',
            incidencia: null,
          },
        }),
      }),
      [`GET /solicitudes/${SOLICITUD}/constancia`]: () => ({ cuerpo: 'pdf' }),
    });
    const crearUrl = vi.fn(() => 'blob:constancia');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: vi.fn() }),
    );
    renderizar(`/solicitudes/${SOLICITUD}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar constancia (PDF)' }));
    expect(await screen.findByText('Constancia descargada')).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === `GET /solicitudes/${SOLICITUD}/constancia`)).toBe(true);
    expect(crearUrl).toHaveBeenCalled();
  });

  it('Tesorería exporta los pagos pendientes a Excel', async () => {
    iniciarSesionComo('TESORERIA');
    const llamadas = simularApi({
      'GET /solicitudes': () => ({
        cuerpo: { datos: [], pagina: 1, tamanoPagina: 20, total: 0 },
      }),
      'GET /solicitudes/exportar': () => ({ cuerpo: 'csv' }),
    });
    const crearUrl = vi.fn(() => 'blob:csv');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: vi.fn() }),
    );
    renderizar('/solicitudes');
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar a Excel (CSV)' }));
    await waitFor(() => expect(crearUrl).toHaveBeenCalled());
    expect(llamadas.some((l) => l.clave === 'GET /solicitudes/exportar')).toBe(true);
  });

  it('en borrador adjunta, descarga y quita soportes', async () => {
    iniciarSesionComo('EMPLEADO');
    const soporte = {
      id: 's1',
      solicitudId: SOLICITUD,
      tipo: 'PRESUPUESTO',
      nombreArchivo: 'presupuesto.pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 2048,
      hash: 'x',
      fechaCarga: '2026-10-01T14:00:00.000Z',
    };
    let soportes: unknown[] = [];
    const llamadas = simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({
        cuerpo: solicitudBase({ estado: 'BORRADOR', soportes: soportes as never }),
      }),
      [`POST /solicitudes/${SOLICITUD}/soportes`]: () => {
        soportes = [soporte];
        return { estado: 201, cuerpo: soporte };
      },
      [`GET /solicitudes/${SOLICITUD}/soportes/s1`]: () => ({ cuerpo: { contenido: 'pdf' } }),
      [`DELETE /solicitudes/${SOLICITUD}/soportes/s1`]: () => {
        soportes = [];
        return { estado: 204 };
      },
    });
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();

    renderizar(`/solicitudes/${SOLICITUD}`);
    const archivo = new File(['%PDF-1.4'], 'presupuesto.pdf', { type: 'application/pdf' });
    fireEvent.change(await screen.findByLabelText('Archivo'), { target: { files: [archivo] } });
    fireEvent.click(screen.getByRole('button', { name: 'Adjuntar' }));
    expect(await screen.findByText(/presupuesto\.pdf · 2 KB/)).toBeInTheDocument();
    const subida = llamadas.find((l) => l.clave.startsWith('POST'))?.cuerpo as FormData;
    expect(subida.get('tipo')).toBe('PRESUPUESTO');

    fireEvent.click(screen.getByRole('button', { name: 'Descargar' }));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByText('Todavía no hay soportes.')).toBeInTheDocument();
  });

  it('en revisión el empleado puede cancelar', async () => {
    iniciarSesionComo('EMPLEADO');
    simularApi({
      [`GET /solicitudes/${SOLICITUD}`]: () => ({ cuerpo: solicitudBase() }),
      [`POST /solicitudes/${SOLICITUD}/cancelar`]: () => ({
        cuerpo: solicitudBase({ estado: 'CANCELADA' }),
      }),
    });
    renderizar(`/solicitudes/${SOLICITUD}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar solicitud' }));
    expect(await screen.findByText('Solicitud cancelada')).toBeInTheDocument();
    expect(screen.getByText('Cancelada', { selector: '.estado' })).toBeInTheDocument();
  });

  it('el administrador de la plataforma no ve solicitudes', () => {
    iniciarSesionComo('ADMIN_PLATAFORMA');
    simularApi({});
    renderizar('/solicitudes');
    expect(screen.getByText(/no aplica a tu rol/)).toBeInTheDocument();
  });
});
