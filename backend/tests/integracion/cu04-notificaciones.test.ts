import request from 'supertest';
import { crearApp } from '../../src/app';
import { AlmacenMemoria } from '../../src/modules/solicitudes';
import { ServicioNotificacionesPg } from '../../src/modules/notificaciones';
import { COLA_CORREOS, type TrabajoCorreo } from '../../src/modules/notificaciones/contrato';
import { env } from '../ayudantes';
import {
  appCu01,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
  type EmpresaPrueba,
} from './cu01-ayudantes';
import {
  correoFalso,
  crearBdTemporal,
  describirConBd,
  tokenDe,
  type BdTemporal,
  type UsuarioPrueba,
} from './cu02-ayudantes';

/** Cola falsa que guarda lo que CU-04 encola, en vez de usar pg-boss real. */
function encoladorFalso() {
  const enviados: Array<{ cola: string; datos: TrabajoCorreo }> = [];
  return {
    enviados,
    async send(cola: string, datos: object) {
      enviados.push({ cola, datos: datos as TrabajoCorreo });
      return 'job-1';
    },
  };
}

const auth = (u: UsuarioPrueba) => ({ Authorization: `Bearer ${tokenDe(u)}` });

describirConBd('CU-04 notificaciones (integración con PostgreSQL)', () => {
  let bd: BdTemporal;

  beforeAll(async () => {
    bd = await crearBdTemporal();
  });
  afterAll(async () => {
    await bd.cerrar();
  });

  /**
   * Monta CU-01 con `appCu01`, le engancha la implementación real de CU-04 al mismo bus,
   * registra un anticipo, lo envía y lo aprueba. Devuelve lo necesario para verificar.
   */
  async function aprobarSolicitud(perfil: 'GRANDE' | 'PYME') {
    const ctx = appCu01(bd.pool);
    const boss = encoladorFalso();
    const notificaciones = new ServicioNotificacionesPg(
      bd.pool,
      { empresas: ctx.deps.empresas },
      boss,
    );
    notificaciones.registrarSuscriptores(ctx.deps.bus);

    const empresa: EmpresaPrueba = await prepararEmpresa(bd.pool, perfil);
    const empleado = await nuevoEmpleado(bd.pool, empresa.id);

    const envio = await solicitudEnviada(ctx.como(empleado), empresa.tipoId, '500.00', 'SALUD');
    expect(envio.status).toBe(200);
    const aprobacion = await ctx
      .como(empresa.rrhh)
      .patch(`/solicitudes/${envio.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'CONTABILIDAD',
      });
    expect(aprobacion.status).toBe(200);

    // Una app cuya ruta /notificaciones usa la implementación real (para probar la bandeja HTTP).
    const appInbox = crearApp(
      env,
      { ...ctx.deps, notificaciones },
      { db: bd.pool, correo: correoFalso().enviador, almacen: new AlmacenMemoria() },
    );
    return { boss, empresa, empleado, appInbox };
  }

  it('empresa grande: avisa a Tesorería, Finanzas y empleado, y encola los correos', async () => {
    const { boss, empresa, empleado } = await aprobarSolicitud('GRANDE');
    const esperados = new Set([empresa.tesoreria.id, empresa.finanzas.id, empleado.id]);

    const { rows } = await bd.pool.query<{
      usuario_id: string;
      canal: string;
      estado_envio: string;
      titulo: string;
    }>(
      `SELECT usuario_id, canal, estado_envio, titulo FROM notificacion
        WHERE empresa_id = $1 AND evento = 'solicitud_aprobada'`,
      [empresa.id],
    );

    const enApp = rows.filter((r) => r.canal === 'APP');
    const porCorreo = rows.filter((r) => r.canal === 'CORREO');

    expect(new Set(enApp.map((r) => r.usuario_id))).toEqual(esperados);
    expect(new Set(porCorreo.map((r) => r.usuario_id))).toEqual(esperados);
    expect(enApp.every((r) => r.estado_envio === 'ENVIADO')).toBe(true);
    expect(enApp.every((r) => r.titulo === 'Solicitud aprobada')).toBe(true);
    expect(porCorreo.every((r) => r.estado_envio === 'PENDIENTE')).toBe(true);

    const correos = boss.enviados.filter((e) => e.datos.evento === 'solicitud_aprobada');
    expect(correos).toHaveLength(3);
    expect(correos.every((e) => e.cola === COLA_CORREOS)).toBe(true);
  });

  it('pyme: aplica los destinatarios por defecto del perfil (RN-10)', async () => {
    const { empresa, empleado } = await aprobarSolicitud('PYME');
    const esperados = new Set([empresa.tesoreria.id, empresa.finanzas.id, empleado.id]);

    const { rows } = await bd.pool.query<{ usuario_id: string }>(
      `SELECT DISTINCT usuario_id FROM notificacion
        WHERE empresa_id = $1 AND evento = 'solicitud_aprobada' AND canal = 'APP'`,
      [empresa.id],
    );
    expect(new Set(rows.map((r) => r.usuario_id))).toEqual(esperados);

    // El aviso de "en revisión" fue solo para RRHH.
    const { rows: revision } = await bd.pool.query<{ usuario_id: string }>(
      `SELECT DISTINCT usuario_id FROM notificacion
        WHERE empresa_id = $1 AND evento = 'solicitud_en_revision' AND canal = 'APP'`,
      [empresa.id],
    );
    expect(new Set(revision.map((r) => r.usuario_id))).toEqual(new Set([empresa.rrhh.id]));
  });

  it('la bandeja solo muestra los avisos propios y respeta el aislamiento (RN-13)', async () => {
    const { empresa, appInbox } = await aprobarSolicitud('GRANDE');

    // Tesorería ve su aviso de aprobación y nada de otros usuarios.
    const bandeja = await request(appInbox).get('/api/notificaciones').set(auth(empresa.tesoreria));
    expect(bandeja.status).toBe(200);
    expect(bandeja.body.pagina).toBe(1);
    expect(bandeja.body.noLeidas).toBe(1);
    expect(
      bandeja.body.datos.every((n: { usuarioId: string }) => n.usuarioId === empresa.tesoreria.id),
    ).toBe(true);
    const aviso = bandeja.body.datos.find(
      (n: { evento: string }) => n.evento === 'solicitud_aprobada',
    );
    expect(aviso).toMatchObject({ titulo: 'Solicitud aprobada', canal: 'APP', leida: false });

    // Marcar como leída baja el contador.
    const leida = await request(appInbox)
      .patch(`/api/notificaciones/${aviso.id}/leida`)
      .set(auth(empresa.tesoreria));
    expect(leida.status).toBe(200);
    expect(leida.body.leida).toBe(true);
    const relectura = await request(appInbox)
      .get('/api/notificaciones')
      .set(auth(empresa.tesoreria));
    expect(relectura.body.noLeidas).toBe(0);

    // Un usuario de otra empresa no ve ni puede marcar el aviso (RN-13).
    const otra = await prepararEmpresa(bd.pool, 'GRANDE');
    const ajena = await request(appInbox).get('/api/notificaciones').set(auth(otra.tesoreria));
    expect(ajena.body.datos).toHaveLength(0);
    const intento = await request(appInbox)
      .patch(`/api/notificaciones/${aviso.id}/leida`)
      .set(auth(otra.tesoreria));
    expect(intento.status).toBe(404);
  });
});
