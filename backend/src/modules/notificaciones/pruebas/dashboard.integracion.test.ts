/**
 * Suite de integración del dashboard de solicitudes (RF-REP-01): conteos y montos por estado
 * y por tipo, exactitud al céntimo, aislamiento entre empresas, permisos por rol, orden estable
 * de los resultados y conformidad con el esquema `Dashboard` de docs/api/openapi.yaml.
 */
import fs from 'node:fs';
import type { Pool } from 'pg';
import request from 'supertest';
import YAML from 'yaml';
import {
  CODIGOS_TIPO_ANTICIPO,
  ESTADOS_SOLICITUD,
  type CodigoTipoAnticipo,
  type EstadoSolicitud,
} from '@alfa/shared';
import { RUTA_OPENAPI } from '../../../app';
import { ServicioSolicitudesPg } from '../../solicitudes';
import {
  appCu01,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
  type EmpresaPrueba,
} from '../../../../tests/ayudantes-solicitudes';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpleado,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

interface FilaPorEstado {
  estado: EstadoSolicitud;
  cantidad: number;
  monto: string;
}
interface FilaPorTipo {
  codigo: CodigoTipoAnticipo;
  cantidad: number;
  monto: string;
}
interface RespuestaDashboard {
  porEstado: FilaPorEstado[];
  porTipo: FilaPorTipo[];
}

/** Lo que se lee del contrato (docs/api/openapi.yaml) para comprobar la forma de la respuesta. */
interface EsquemaFila {
  required: string[];
  properties: Record<string, unknown>;
}
interface Contrato {
  components: {
    schemas: {
      Dashboard: {
        required: string[];
        properties: { porEstado: { items: EsquemaFila }; porTipo: { items: EsquemaFila } };
      };
      Monto: { pattern: string };
      EstadoSolicitud: { enum: string[] };
      CodigoTipoAnticipo: { enum: string[] };
    };
  };
}
// Esquemas del contrato OpenAPI, para validar que la respuesta tiene la forma publicada.
const esquemas = (YAML.parse(fs.readFileSync(RUTA_OPENAPI, 'utf8')) as Contrato).components.schemas;

describirConBd('CU-04 dashboard de solicitudes por estado y tipo (RF-REP-01)', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let ctx: ReturnType<typeof appCu01>;

  // Empresas de la prueba. Cada una guarda lo que sembró para comparar con el dashboard.
  let grande: EmpresaPrueba; // flujo real de CU-01: un caso por estado
  let pyme: EmpresaPrueba; // otra empresa, con otras cifras (aislamiento)
  let vacia: EmpresaPrueba; // sin solicitudes
  let ocho: EmpresaPrueba; // los ocho estados, sembrados por SQL
  let variada: EmpresaPrueba; // tres tipos de anticipo, en un orden distinto al del código

  const ID_VIATICOS = '00000000-0000-4000-8000-000000000001';
  const ID_JORNADA = '00000000-0000-4000-8000-000000000002';

  // Pide el dashboard como el usuario dado y devuelve el cuerpo de la respuesta.
  const dashboardDe = async (u: EmpresaPrueba['rrhh']) =>
    (await ctx.como(u).get('/reportes/dashboard')).body as RespuestaDashboard;

  /** Un empleado nuevo con una solicitud ya enviada: queda EN_REVISION (o RECHAZADA si la causal no vale). */
  async function enviar(empresa: EmpresaPrueba, monto: string, causal = 'SALUD') {
    const usuario = await nuevoEmpleado(pool, empresa.id);
    const cliente = ctx.como(usuario);
    const r = await solicitudEnviada(cliente, empresa.tipoId, monto, causal);
    expect(r.status).toBe(200);
    return { cliente, id: r.body.id as string };
  }

  /** Crea un empleado con una solicitud en BORRADOR (sin enviar). */
  async function borrador(empresa: EmpresaPrueba, monto: string) {
    const usuario = await nuevoEmpleado(pool, empresa.id);
    const r = await ctx
      .como(usuario)
      .post('/solicitudes', { tipoId: empresa.tipoId, causal: 'SALUD', montoSolicitado: monto });
    expect(r.status).toBe(201);
  }

  /** RRHH aprueba la solicitud con pago por CONTABILIDAD (queda PAGO_INSTRUIDO). */
  async function aprobar(empresa: EmpresaPrueba, id: string) {
    const r = await ctx
      .como(empresa.rrhh)
      .patch(`/solicitudes/${id}/decision`, { decision: 'APROBAR', canalPago: 'CONTABILIDAD' });
    expect(r.status).toBe(200);
  }

  /** Tesorería confirma el pago (la solicitud queda PAGADA). */
  async function pagar(empresa: EmpresaPrueba, id: string) {
    const r = await ctx.como(empresa.tesoreria).post(`/solicitudes/${id}/confirmacion-pago`, {
      resultado: 'PAGADO',
      referenciaPago: 'REF-0001',
    });
    expect(r.status).toBe(200);
  }

  /** Inserta solicitudes directamente, para los estados y tipos que la API de CU-01 no deja en la base. */
  async function sembrar(
    empresa: EmpresaPrueba,
    filas: { tipoId?: string; estado: EstadoSolicitud; monto: string; aprobable?: string | null }[],
  ) {
    const empleadoId = await insertarEmpleado(pool, empresa.id);
    for (const f of filas) {
      await pool.query(
        `INSERT INTO solicitud_anticipo
           (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable, estado, motivo_rechazo)
         VALUES ($1, $2, $3, 'SALUD', $4, $5, $6, $7)`,
        [
          empresa.id,
          empleadoId,
          f.tipoId ?? empresa.tipoId,
          f.monto,
          f.aprobable === undefined ? f.monto : f.aprobable,
          f.estado,
          f.estado === 'RECHAZADA' ? 'Rechazada para la prueba' : null,
        ],
      );
    }
  }

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    ctx = appCu01(pool);
    grande = await prepararEmpresa(pool, 'GRANDE');
    pyme = await prepararEmpresa(pool, 'PYME');
    vacia = await prepararEmpresa(pool, 'GRANDE');
    ocho = await prepararEmpresa(pool, 'GRANDE');
    variada = await prepararEmpresa(pool, 'PYME');

    // --- Empresa grande, con CU-01 de verdad. Los montos tienen céntimos que un float no suma bien.
    await borrador(grande, '50.05'); // BORRADOR
    await borrador(grande, '10.10'); // BORRADOR
    await enviar(grande, '100.10'); // EN_REVISION
    await enviar(grande, '200.20'); // EN_REVISION
    const aRechazar = await enviar(grande, '900.00'); // EN_REVISION con aprobable ajustado a 750,00
    const rechazo = await ctx.como(grande.rrhh).patch(`/solicitudes/${aRechazar.id}/decision`, {
      decision: 'RECHAZAR',
      motivo: 'El presupuesto está ilegible.',
    });
    expect(rechazo.status).toBe(200); // RECHAZADA por RRHH
    await enviar(grande, '40.00', 'VACACIONES'); // RECHAZADA por el sistema: sin monto aprobable
    const aCancelar = await enviar(grande, '25.25');
    expect((await aCancelar.cliente.post(`/solicitudes/${aCancelar.id}/cancelar`)).status).toBe(
      200,
    ); // CANCELADA
    await aprobar(grande, (await enviar(grande, '300.00')).id); // PAGO_INSTRUIDO
    for (const monto of ['120.30', '80.70']) {
      const { id } = await enviar(grande, monto);
      await aprobar(grande, id);
      await pagar(grande, id); // PAGADA
    }

    // --- Empresa pyme, con otras cifras.
    await enviar(pyme, '75.50'); // EN_REVISION
    await borrador(pyme, '0.30'); // BORRADOR
    const pagada = await enviar(pyme, '10.05');
    await aprobar(pyme, pagada.id);
    await pagar(pyme, pagada.id); // PAGADA

    // --- Los ocho estados. ENVIADA y APROBADA son transitorios: la API nunca los deja guardados.
    const montos: Record<EstadoSolicitud, string> = {
      BORRADOR: '1.01',
      ENVIADA: '2.02',
      EN_REVISION: '3.03',
      APROBADA: '4.04',
      RECHAZADA: '5.05',
      CANCELADA: '6.06',
      PAGO_INSTRUIDO: '7.07',
      PAGADA: '8.08',
    };
    await sembrar(
      ocho,
      [...ESTADOS_SOLICITUD].reverse().map((estado) => ({ estado, monto: montos[estado] })),
    );

    // --- Tres tipos de anticipo. CU-01 solo admite prestaciones, así que los otros dos se siembran.
    // Los ids más bajos hacen que el resumen los entregue en el orden contrario al del código.
    await pool.query(
      `INSERT INTO tipo_anticipo (id, empresa_id, codigo, nombre, tope_monto) VALUES
         ($1, $3, 'VIATICOS', 'Viáticos', 500),
         ($2, $3, 'JORNADA_EXTENDIDA', 'Reembolso por jornada extendida', 300)`,
      [ID_VIATICOS, ID_JORNADA, variada.id],
    );
    await enviar(variada, '100.00'); // PRESTACIONES, EN_REVISION
    await sembrar(variada, [
      { tipoId: ID_JORNADA, estado: 'PAGADA', monto: '30.30' },
      { tipoId: ID_VIATICOS, estado: 'BORRADOR', monto: '20.20', aprobable: null },
    ]);
  }, 180_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ---------------------------------------------------------------------------
  describe('conteos y montos de la empresa del usuario', () => {
    it('cuenta y suma cada estado y cada tipo; los montos viajan como texto con dos decimales', async () => {
      const r = await ctx.como(grande.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(200);
      expect(r.body).toEqual({
        porEstado: [
          { estado: 'BORRADOR', cantidad: 2, monto: '60.15' },
          { estado: 'EN_REVISION', cantidad: 2, monto: '300.30' },
          // 750,00 de la rechazada por RRHH (aprobable ajustado) + 40,00 de la del sistema (solo tiene el solicitado).
          { estado: 'RECHAZADA', cantidad: 2, monto: '790.00' },
          { estado: 'CANCELADA', cantidad: 1, monto: '25.25' },
          { estado: 'PAGO_INSTRUIDO', cantidad: 1, monto: '300.00' },
          { estado: 'PAGADA', cantidad: 2, monto: '201.00' },
        ],
        porTipo: [{ codigo: 'PRESTACIONES', cantidad: 10, monto: '1676.70' }],
      });
    });

    it('los ocho estados llegan en el orden de ESTADOS_SOLICITUD, sin importar cómo se guardaron', async () => {
      const r = await ctx.como(ocho.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(200);
      expect(r.body.porEstado).toEqual([
        { estado: 'BORRADOR', cantidad: 1, monto: '1.01' },
        { estado: 'ENVIADA', cantidad: 1, monto: '2.02' },
        { estado: 'EN_REVISION', cantidad: 1, monto: '3.03' },
        { estado: 'APROBADA', cantidad: 1, monto: '4.04' },
        { estado: 'RECHAZADA', cantidad: 1, monto: '5.05' },
        { estado: 'CANCELADA', cantidad: 1, monto: '6.06' },
        { estado: 'PAGO_INSTRUIDO', cantidad: 1, monto: '7.07' },
        { estado: 'PAGADA', cantidad: 1, monto: '8.08' },
      ]);
      expect(r.body.porEstado.map((f: FilaPorEstado) => f.estado)).toEqual([...ESTADOS_SOLICITUD]);
      expect(r.body.porTipo).toEqual([{ codigo: 'PRESTACIONES', cantidad: 8, monto: '36.36' }]);
    });

    it('los tipos llegan en el orden de CODIGOS_TIPO_ANTICIPO aunque el resumen los entregue al revés', async () => {
      // Condición de la prueba: CU-01 entrega estos tipos por id, y aquí el orden es el contrario.
      const resumen = await new ServicioSolicitudesPg(pool).resumenPorEstadoYTipo(variada.id);
      expect(resumen.porTipo.map((f) => f.tipoId)).toEqual([
        ID_VIATICOS,
        ID_JORNADA,
        variada.tipoId,
      ]);

      const r = await ctx.como(variada.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(200);
      expect(r.body.porTipo).toEqual([
        { codigo: 'PRESTACIONES', cantidad: 1, monto: '100.00' },
        { codigo: 'JORNADA_EXTENDIDA', cantidad: 1, monto: '30.30' },
        { codigo: 'VIATICOS', cantidad: 1, monto: '20.20' },
      ]);
      expect(r.body.porTipo.map((f: FilaPorTipo) => f.codigo)).toEqual([...CODIGOS_TIPO_ANTICIPO]);
    });

    it('el orden lo pone el dashboard: no depende del orden en que CU-01 entregue las filas', async () => {
      // PostgreSQL ya ordena los estados como ESTADOS_SOLICITUD, así que sin este desorden
      // una ruta que dejara de ordenar pasaría las demás pruebas sin que nadie lo notara.
      const real = ctx.deps.solicitudes.resumenPorEstadoYTipo.bind(ctx.deps.solicitudes);
      const girar = <T>(filas: T[], n: number) => [...filas.slice(n), ...filas.slice(0, n)];
      jest
        .spyOn(ctx.deps.solicitudes, 'resumenPorEstadoYTipo')
        .mockImplementation(async (empresaId) => {
          const resumen = await real(empresaId);
          return { porEstado: girar(resumen.porEstado, 3), porTipo: girar(resumen.porTipo, 1) };
        });

      const conOchoEstados = await dashboardDe(ocho.rrhh);
      expect(conOchoEstados.porEstado.map((f) => f.estado)).toEqual([...ESTADOS_SOLICITUD]);

      const conTresTipos = await dashboardDe(variada.rrhh);
      expect(conTresTipos.porTipo.map((f) => f.codigo)).toEqual([...CODIGOS_TIPO_ANTICIPO]);
      // El desorden era real: lo que CU-01 entregó no estaba en el orden final.
      const entregado = await ctx.deps.solicitudes.resumenPorEstadoYTipo(ocho.id);
      expect(entregado.porEstado.map((f) => f.estado)).not.toEqual([...ESTADOS_SOLICITUD]);
    });

    it('Finanzas también ve el dashboard, con las mismas cifras que RRHH', async () => {
      const deRrhh = await ctx.como(grande.rrhh).get('/reportes/dashboard');
      const deFinanzas = await ctx.como(grande.finanzas).get('/reportes/dashboard');
      expect(deFinanzas.status).toBe(200);
      expect(deFinanzas.body).toEqual(deRrhh.body);
      expect(deFinanzas.body.porTipo[0]).toMatchObject({ cantidad: 10, monto: '1676.70' });
    });

    it('una empresa sin solicitudes recibe listas vacías, no un error ni datos de ejemplo', async () => {
      const r = await ctx.como(vacia.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ porEstado: [], porTipo: [] });
    });

    it('el orden es estable: consultar de nuevo, también a la vez, da exactamente lo mismo', async () => {
      const primera = await ctx.como(grande.rrhh).get('/reportes/dashboard');
      const otras = await Promise.all(
        [1, 2, 3].map(() => ctx.como(grande.rrhh).get('/reportes/dashboard')),
      );
      for (const r of otras) expect(r.text).toBe(primera.text);
    });

    it('la respuesta tiene exactamente la forma del esquema Dashboard del OpenAPI', async () => {
      const { Dashboard, Monto, EstadoSolicitud, CodigoTipoAnticipo } = esquemas;
      const lista = (o: object) => Object.keys(o).sort();

      for (const empresa of [grande, variada]) {
        const body = await dashboardDe(empresa.rrhh);
        // Solo porEstado y porTipo: ni montoTotal, ni tipo, ni nada más.
        expect(lista(body)).toEqual([...Dashboard.required].sort());
        expect(lista(Dashboard.properties)).toEqual([...Dashboard.required].sort());

        const porEstado = Dashboard.properties.porEstado.items;
        expect(body.porEstado.length).toBeGreaterThan(0);
        for (const fila of body.porEstado) {
          expect(lista(fila)).toEqual([...porEstado.required].sort());
          expect(lista(fila)).toEqual(lista(porEstado.properties));
          expect(EstadoSolicitud.enum).toContain(fila.estado);
          expect(Number.isInteger(fila.cantidad)).toBe(true);
          expect(typeof fila.monto).toBe('string');
          expect(fila.monto).toMatch(new RegExp(Monto.pattern));
        }

        const porTipo = Dashboard.properties.porTipo.items;
        expect(body.porTipo.length).toBeGreaterThan(0);
        for (const fila of body.porTipo) {
          expect(lista(fila)).toEqual([...porTipo.required].sort());
          expect(lista(fila)).toEqual(lista(porTipo.properties));
          expect(CodigoTipoAnticipo.enum).toContain(fila.codigo);
          expect(Number.isInteger(fila.cantidad)).toBe(true);
          expect(typeof fila.monto).toBe('string');
          expect(fila.monto).toMatch(new RegExp(Monto.pattern));
        }
      }
    });
  });

  // ---------------------------------------------------------------------------
  describe('aislamiento entre empresas (RN-13, RNF-02)', () => {
    const deLaPyme = {
      porEstado: [
        { estado: 'BORRADOR', cantidad: 1, monto: '0.30' },
        { estado: 'EN_REVISION', cantidad: 1, monto: '75.50' },
        { estado: 'PAGADA', cantidad: 1, monto: '10.05' },
      ],
      porTipo: [{ codigo: 'PRESTACIONES', cantidad: 3, monto: '85.85' }],
    };

    it('cada empresa ve solo lo suyo', async () => {
      expect(await dashboardDe(pyme.rrhh)).toEqual(deLaPyme);
      expect(await dashboardDe(pyme.finanzas)).toEqual(deLaPyme);
      // Lo de la pyme no se mezcla con lo de la empresa grande.
      expect((await dashboardDe(grande.rrhh)).porTipo).toEqual([
        { codigo: 'PRESTACIONES', cantidad: 10, monto: '1676.70' },
      ]);
    });

    it('un empresaId en la consulta o en el cuerpo se ignora: la empresa sale solo del token', async () => {
      const ajena = grande.id;
      const consultas = [
        `/reportes/dashboard?empresaId=${ajena}`,
        `/reportes/dashboard?empresa_id=${ajena}&empresaId=${ajena}`,
        '/reportes/dashboard?empresaId=no-es-un-id',
      ];
      for (const url of consultas) {
        const r = await ctx.como(pyme.rrhh).get(url);
        expect([url, r.status]).toEqual([url, 200]);
        expect(r.body).toEqual(deLaPyme);
      }
      const conCuerpo = await ctx
        .como(pyme.finanzas)
        .get('/reportes/dashboard')
        .send({ empresaId: ajena });
      expect(conCuerpo.status).toBe(200);
      expect(conCuerpo.body).toEqual(deLaPyme);

      // Y al revés: la empresa grande no cambia a la pyme.
      const r = await ctx.como(grande.rrhh).get(`/reportes/dashboard?empresaId=${pyme.id}`);
      expect(r.body.porTipo).toEqual([{ codigo: 'PRESTACIONES', cantidad: 10, monto: '1676.70' }]);
    });

    it('el administrador de la plataforma no tiene dashboard: no puede pedir el de ninguna empresa', async () => {
      const plataforma = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
      const r = await ctx.como(plataforma).get(`/reportes/dashboard?empresaId=${grande.id}`);
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('ACCESO_DENEGADO');
      expect(r.body).not.toHaveProperty('porEstado');
    });
  });

  // ---------------------------------------------------------------------------
  describe('quién puede verlo', () => {
    it('el empleado y Tesorería reciben 403 y ningún dato', async () => {
      const empleado = await nuevoEmpleado(pool, grande.id);
      for (const usuario of [empleado, grande.tesoreria]) {
        const r = await ctx.como(usuario).get('/reportes/dashboard');
        expect([usuario.rol, r.status, r.body.codigo]).toEqual([
          usuario.rol,
          403,
          'ACCESO_DENEGADO',
        ]);
        expect(r.body).not.toHaveProperty('porEstado');
        expect(r.body).not.toHaveProperty('porTipo');
      }
    });

    it('sin sesión o con un token inválido responde 401', async () => {
      const sin = await request(ctx.app).get('/api/reportes/dashboard');
      expect(sin.status).toBe(401);
      expect(sin.body.codigo).toBe('NO_AUTENTICADO');

      const invalido = await request(ctx.app)
        .get('/api/reportes/dashboard')
        .set('Authorization', 'Bearer esto.no.es.un.token');
      expect(invalido.status).toBe(401);
    });
  });

  // ---------------------------------------------------------------------------
  describe('si algo falla, responde el error: no hay datos de contingencia', () => {
    it('si CU-01 no puede entregar el resumen responde 500 y ningún dato', async () => {
      jest
        .spyOn(ctx.deps.solicitudes, 'resumenPorEstadoYTipo')
        .mockRejectedValue(new Error('la base no responde'));
      const r = await ctx.como(grande.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(500);
      expect(r.body).toEqual({ codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' });
    });

    it('si CU-02 no puede resolver un tipo responde 500 y ningún dato', async () => {
      jest
        .spyOn(ctx.deps.empresas, 'obtenerTipoAnticipo')
        .mockRejectedValue(new Error('CU-02 caído'));
      const r = await ctx.como(grande.rrhh).get('/reportes/dashboard');
      expect(r.status).toBe(500);
      expect(r.body).not.toHaveProperty('porTipo');
      expect(r.body.codigo).toBe('ERROR_INTERNO');
    });

    it('un tipo que ya no se encuentra se omite con una advertencia, sin inventar su código', async () => {
      const original = ctx.deps.empresas.obtenerTipoAnticipo.bind(ctx.deps.empresas);
      jest
        .spyOn(ctx.deps.empresas, 'obtenerTipoAnticipo')
        .mockImplementation(async (empresaId, tipoId) =>
          tipoId === ID_JORNADA ? null : original(empresaId, tipoId),
        );
      const advertencia = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

      const r = await ctx.como(variada.rrhh).get('/reportes/dashboard');

      expect(r.status).toBe(200);
      expect(r.body.porTipo).toEqual([
        { codigo: 'PRESTACIONES', cantidad: 1, monto: '100.00' },
        { codigo: 'VIATICOS', cantidad: 1, monto: '20.20' },
      ]);
      // Los estados no dependen de los tipos: siguen completos.
      expect(r.body.porEstado).toEqual([
        { estado: 'BORRADOR', cantidad: 1, monto: '20.20' },
        { estado: 'EN_REVISION', cantidad: 1, monto: '100.00' },
        { estado: 'PAGADA', cantidad: 1, monto: '30.30' },
      ]);
      expect(advertencia).toHaveBeenCalledTimes(1);
      expect(String(advertencia.mock.calls[0][0])).toContain(ID_JORNADA);
      expect(String(advertencia.mock.calls[0][0])).toContain(variada.id);
    });
  });
});
