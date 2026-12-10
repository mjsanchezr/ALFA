/**
 * Suite de integración de CU-04 contra PostgreSQL real y el flujo real de CU-01: quién recibe
 * cada aviso por evento y perfil, correos pendientes en cola, reglas personalizadas por empresa,
 * idempotencia, aislamiento ante fallos (RNF-10) y la API de la bandeja (listar y marcar leído).
 *
 * Qué prueba: backend/src/shared/eventos/bus.ts, backend/src/modules/notificaciones/index.ts.
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import type { Pool } from 'pg';
import request from 'supertest';
import { BusEnMemoria } from '../../../shared/eventos/bus';
import { ServicioNotificacionesPg } from '..';
import {
  appCu04,
  avisosDeSolicitud,
  empresaConReglas,
  eventoDe,
  insertarAviso,
  reemplazarReglas,
  resumenDeAvisos,
  solicitudNueva,
  type AppCu04,
} from './ayudantes';
import { nuevoEmpleado, prepararEmpresa } from '../../../../tests/ayudantes-solicitudes';
import {
  crearBdTemporal,
  describirConBd,
  insertarEmpleado,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

describirConBd('CU-04 avisos en la bandeja y encolado de correos', () => {
  let bd: BdTemporal;
  let pool: Pool;
  let ctx: AppCu04;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    ctx = appCu04(pool);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    ctx.encolador.encolados.length = 0;
    ctx.encolador.fallarPara.clear();
    ctx.encolador.fallarSiempre = false;
  });

  /** Aprueba la solicitud como RRHH (canal de pago CONTABILIDAD). */
  const aprobar = (rrhh: Parameters<AppCu04['como']>[0], id: string) =>
    ctx.como(rrhh).patch(`/solicitudes/${id}/decision`, {
      decision: 'APROBAR',
      canalPago: 'CONTABILIDAD',
    });

  // ---------------------------------------------------------------------------
  describe('UC-04.1 avisos según la tabla de destinatarios (flujo real de CU-01)', () => {
    it.each([['GRANDE' as const], ['PYME' as const]])(
      'empresa %s: enviar la solicitud avisa solo a RRHH',
      async (perfil) => {
        const e = await empresaConReglas(pool, perfil);
        const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);

        const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_en_revision');
        expect(resumenDeAvisos(avisos, { rrhh: e.rrhh })).toEqual(['rrhh:APP', 'rrhh:CORREO']);
        const app = avisos.find((a) => a.canal === 'APP')!;
        expect(app).toMatchObject({
          empresa_id: e.id,
          titulo: 'Nueva solicitud lista para revisión',
          estado_envio: 'ENVIADO',
          leida: false,
        });
        expect(app.mensaje).toContain('Ana Pérez solicitó 900,00 VES (aprobable 750,00 VES)');
        expect(app.fecha_envio).toBeInstanceOf(Date);
      },
    );

    it('GRANDE: aprobar avisa a Tesorería, Finanzas y al empleado, por la bandeja y por correo', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      expect((await aprobar(e.rrhh, s.id)).status).toBe(200);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const quienes = {
        rrhh: e.rrhh,
        tesoreria: e.tesoreria,
        finanzas: e.finanzas,
        empleado: s.usuario,
      };
      expect(resumenDeAvisos(avisos, quienes)).toEqual([
        'empleado:APP',
        'empleado:CORREO',
        'finanzas:APP',
        'finanzas:CORREO',
        'tesoreria:APP',
        'tesoreria:CORREO',
      ]);
      const deTesoreria = avisos.find((a) => a.usuario_id === e.tesoreria.id && a.canal === 'APP')!;
      expect(deTesoreria.titulo).toBe('Solicitud aprobada: pago por ejecutar');
      expect(deTesoreria.mensaje).toContain('Tesorería');
      expect(deTesoreria.mensaje).toContain('750,00 VES');
      const delEmpleado = avisos.find((a) => a.usuario_id === s.usuario.id && a.canal === 'APP')!;
      expect(delEmpleado.titulo).toBe('Tu solicitud fue aprobada');
    });

    it('PYME: aprobar avisa a Administración, Gerencia y al empleado, con esos nombres', async () => {
      const e = await empresaConReglas(pool, 'PYME');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
      expect(resumenDeAvisos(avisos, quienes)).toHaveLength(6);
      for (const a of avisos) {
        expect(a.mensaje).toContain('Administración');
        expect(a.mensaje).not.toContain('Tesorería');
      }
    });

    it('rechazar avisa solo al empleado y le dice el motivo', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const r = await ctx.como(e.rrhh).patch(`/solicitudes/${s.id}/decision`, {
        decision: 'RECHAZAR',
        motivo: 'El presupuesto está ilegible.',
      });
      expect(r.status).toBe(200);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_rechazada');
      expect(resumenDeAvisos(avisos, { empleado: s.usuario })).toEqual([
        'empleado:APP',
        'empleado:CORREO',
      ]);
      const app = avisos.find((a) => a.canal === 'APP')!;
      expect(app.titulo).toBe('Tu solicitud fue rechazada');
      expect(app.mensaje).toContain('Motivo: El presupuesto está ilegible.');
    });

    it('cancelar avisa a RRHH', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      expect((await s.cliente.post(`/solicitudes/${s.id}/cancelar`)).status).toBe(200);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_cancelada');
      expect(resumenDeAvisos(avisos, { rrhh: e.rrhh, empleado: s.usuario })).toEqual([
        'rrhh:APP',
        'rrhh:CORREO',
      ]);
      expect(avisos[0].titulo).toBe('Solicitud cancelada por el empleado');
      expect(avisos[0].mensaje).toContain('Ana Pérez canceló su solicitud');
    });

    it.each([['GRANDE' as const], ['PYME' as const]])(
      'empresa %s: confirmar el pago avisa a Finanzas y al empleado',
      async (perfil) => {
        const e = await empresaConReglas(pool, perfil);
        const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
        await aprobar(e.rrhh, s.id);
        const pago = await ctx.como(e.tesoreria).post(`/solicitudes/${s.id}/confirmacion-pago`, {
          resultado: 'PAGADO',
          referenciaPago: 'REF-001',
        });
        expect(pago.status).toBe(200);

        const avisos = await avisosDeSolicitud(pool, s.id, 'pago_confirmado');
        const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
        expect(resumenDeAvisos(avisos, quienes)).toEqual([
          'empleado:APP',
          'empleado:CORREO',
          'finanzas:APP',
          'finanzas:CORREO',
        ]);
        const finanzas = avisos.find((a) => a.usuario_id === e.finanzas.id && a.canal === 'APP')!;
        const empleado = avisos.find((a) => a.usuario_id === s.usuario.id && a.canal === 'APP')!;
        expect(finanzas.titulo).toBe('Pago confirmado');
        expect(empleado.titulo).toBe('Recibiste tu anticipo');
        expect(finanzas.mensaje).toContain('Ana Pérez');
        expect(empleado.mensaje).not.toContain('Ana Pérez');
      },
    );

    it('el texto del empleado y el del personal son distintos', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);
      const avisos = (await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada')).filter(
        (a) => a.canal === 'APP',
      );
      expect(new Set(avisos.map((a) => a.mensaje)).size).toBe(3);
      expect(new Set(avisos.map((a) => a.titulo)).size).toBeGreaterThanOrEqual(2);
    });

    it('no avisa a nadie de otra empresa', async () => {
      const a = await empresaConReglas(pool, 'GRANDE');
      const b = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, a.id, a.tipoId);
      await aprobar(a.rrhh, s.id);
      const { rows } = await pool.query(
        `SELECT 1 FROM notificacion WHERE usuario_id = ANY($1) OR empresa_id = $2`,
        [[b.rrhh.id, b.tesoreria.id, b.finanzas.id], b.id],
      );
      expect(rows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe('correo: fila PENDIENTE y trabajo en la cola', () => {
    it('cada fila CORREO queda PENDIENTE y se encola con su notificacionId', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);

      const filas = (await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada')).filter(
        (a) => a.canal === 'CORREO',
      );
      expect(filas).toHaveLength(3);
      for (const fila of filas) {
        expect(fila.estado_envio).toBe('PENDIENTE');
        expect(fila.fecha_envio).toBeNull();
      }
      const emails = new Map([
        [e.tesoreria.id, e.tesoreria.email],
        [e.finanzas.id, e.finanzas.email],
        [s.usuario.id, s.usuario.email],
      ]);
      const encolados = ctx.encolador.encolados.filter((t) => t.evento === 'solicitud_aprobada');
      expect(encolados).toHaveLength(3);
      for (const fila of filas) {
        expect(encolados).toContainEqual({
          notificacionId: fila.id,
          para: emails.get(fila.usuario_id),
          asunto: fila.titulo,
          cuerpo: fila.mensaje,
          evento: 'solicitud_aprobada',
        });
      }
    });

    it('la bandeja (APP) no se encola: solo el correo', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const idsApp = (await avisosDeSolicitud(pool, s.id))
        .filter((a) => a.canal === 'APP')
        .map((a) => a.id);
      expect(idsApp).toHaveLength(1);
      expect(ctx.encolador.encolados.map((t) => t.notificacionId)).not.toContain(idsApp[0]);
    });

    it('sin encolador configurado la fila CORREO queda PENDIENTE y la bandeja se crea igual', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const bus = new BusEnMemoria();
      new ServicioNotificacionesPg(pool, () => ctx.deps).registrarSuscriptores(bus);
      await bus.publicar(eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada'));

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      expect(avisos).toHaveLength(6);
      expect(avisos.filter((a) => a.canal === 'CORREO').map((a) => a.estado_envio)).toEqual([
        'PENDIENTE',
        'PENDIENTE',
        'PENDIENTE',
      ]);
      expect(
        avisos.filter((a) => a.canal === 'APP').every((a) => a.estado_envio === 'ENVIADO'),
      ).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  describe('reglas de la empresa y destinatarios', () => {
    it('respeta las reglas: si solo hay canal APP no se crean filas CORREO ni se encola', async () => {
      const e = await prepararEmpresa(pool, 'GRANDE');
      await reemplazarReglas(pool, e.id, 'solicitud_en_revision', [
        { rol: 'ADMIN_RRHH', canal: 'APP' },
      ]);
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_en_revision');
      expect(resumenDeAvisos(avisos, { rrhh: e.rrhh })).toEqual(['rrhh:APP']);
      expect(ctx.encolador.encolados).toHaveLength(0);
    });

    it('una regla de otro rol cambia a quién se avisa (solo Finanzas, solo por correo)', async () => {
      const e = await prepararEmpresa(pool, 'GRANDE');
      await reemplazarReglas(pool, e.id, 'solicitud_en_revision', [
        { rol: 'FINANZAS', canal: 'CORREO' },
        { rol: 'EMPLEADO_SOLICITANTE', canal: 'APP' },
      ]);
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_en_revision');
      expect(resumenDeAvisos(avisos, { finanzas: e.finanzas, empleado: s.usuario })).toEqual([
        'empleado:APP',
        'finanzas:CORREO',
      ]);
      expect(avisos.find((a) => a.usuario_id === s.usuario.id)!.titulo).toBe(
        'Tu solicitud está en revisión',
      );
    });

    it('sin reglas guardadas usa los destinatarios por defecto del perfil, por ambos canales', async () => {
      for (const perfil of ['GRANDE', 'PYME'] as const) {
        const e = await prepararEmpresa(pool, perfil); // sin sembrar reglas
        const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
        await aprobar(e.rrhh, s.id);
        const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
        const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
        expect(resumenDeAvisos(avisos, quienes)).toHaveLength(6);
        expect(avisos.filter((a) => a.canal === 'CORREO')).toHaveLength(3);
      }
    });

    it('varios usuarios con el mismo rol reciben cada uno su aviso', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const otraRrhh = await insertarUsuario(pool, 'ADMIN_RRHH', e.id);
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_en_revision');
      expect(resumenDeAvisos(avisos, { rrhh: e.rrhh, otraRrhh })).toEqual([
        'otraRrhh:APP',
        'otraRrhh:CORREO',
        'rrhh:APP',
        'rrhh:CORREO',
      ]);
    });

    it('un usuario que cumple dos reglas recibe cada canal una sola vez', async () => {
      const e = await prepararEmpresa(pool, 'GRANDE');
      // El mismo rol repetido por dos reglas y un canal duplicado a través del solicitante.
      await reemplazarReglas(pool, e.id, 'solicitud_aprobada', [
        { rol: 'TESORERIA', canal: 'APP' },
        { rol: 'TESORERIA', canal: 'CORREO' },
        { rol: 'EMPLEADO_SOLICITANTE', canal: 'APP' },
      ]);
      // Una cuenta de Tesorería que además es el empleado solicitante.
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await pool.query(`UPDATE usuario SET rol = 'TESORERIA' WHERE id = $1`, [s.usuario.id]);
      await aprobar(e.rrhh, s.id);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const delDoble = avisos.filter((a) => a.usuario_id === s.usuario.id);
      expect(delDoble.map((a) => a.canal).sort()).toEqual(['APP', 'CORREO']);
      // Es el solicitante: se le habla como solicitante.
      expect(delDoble.every((a) => a.titulo === 'Tu solicitud fue aprobada')).toBe(true);
      expect(avisos.filter((a) => a.usuario_id === e.tesoreria.id)).toHaveLength(2);
    });

    it('un usuario inactivo (por rol) no recibe aviso, aunque los demás sí', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      await pool.query(`UPDATE usuario SET activo = FALSE WHERE id = $1`, [e.tesoreria.id]);
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
      expect(resumenDeAvisos(avisos, quienes)).toEqual([
        'empleado:APP',
        'empleado:CORREO',
        'finanzas:APP',
        'finanzas:CORREO',
      ]);
      expect(ctx.encolador.para(e.tesoreria)).toHaveLength(0);
    });

    it('un empleado con la cuenta inactiva no recibe aviso', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await pool.query(`UPDATE usuario SET activo = FALSE WHERE id = $1`, [s.usuario.id]);
      await ctx
        .como(e.rrhh)
        .patch(`/solicitudes/${s.id}/decision`, { decision: 'RECHAZAR', motivo: 'Falta soporte.' });

      expect(await avisosDeSolicitud(pool, s.id, 'solicitud_rechazada')).toHaveLength(0);
      expect(ctx.encolador.para(s.usuario)).toHaveLength(0);
    });

    it('un empleado sin cuenta de usuario no rompe los avisos de los demás', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const sinCuenta = await insertarEmpleado(pool, e.id);
      await ctx.deps.bus.publicar(eventoDe(e.id, s.id, sinCuenta, 'solicitud_aprobada'));

      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas };
      expect(resumenDeAvisos(avisos, quienes)).toEqual([
        'finanzas:APP',
        'finanzas:CORREO',
        'tesoreria:APP',
        'tesoreria:CORREO',
      ]);
    });
  });

  // ---------------------------------------------------------------------------
  describe('idempotencia', () => {
    it('publicar dos veces el mismo evento no duplica avisos ni correos encolados', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const evento = eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada');

      await ctx.deps.bus.publicar(evento);
      const primera = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const encoladosAntes = ctx.encolador.encolados.length;
      await ctx.deps.bus.publicar(evento);
      await ctx.deps.bus.publicar(evento);

      const despues = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      expect(primera).toHaveLength(6);
      expect(despues.map((a) => a.id)).toEqual(primera.map((a) => a.id));
      expect(ctx.encolador.encolados).toHaveLength(encoladosAntes);
    });

    it('eventos distintos de la misma solicitud sí generan avisos distintos', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);
      const eventos = new Set((await avisosDeSolicitud(pool, s.id)).map((a) => a.evento));
      expect(eventos).toEqual(new Set(['solicitud_en_revision', 'solicitud_aprobada']));
    });
  });

  // ---------------------------------------------------------------------------
  describe('aislamiento por destinatario y fallos (RNF-10)', () => {
    // Se prueba con cada destinatario como el que falla: así la prueba falla sea cual sea el orden
    // en que se avisa y no solo cuando el fallo pilla a alguien que no tiene a nadie detrás.
    it.each([['tesoreria'], ['finanzas'], ['empleado']] as const)(
      'si el encolado falla para %s: su fila queda FALLIDO, los demás reciben y nada se propaga',
      async (quienFalla) => {
        const e = await empresaConReglas(pool, 'GRANDE');
        const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
        const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
        ctx.encolador.fallarPara.add(quienes[quienFalla].email);

        const r = await aprobar(e.rrhh, s.id);
        expect(r.status).toBe(200);
        expect(r.body.estado).toBe('PAGO_INSTRUIDO');

        const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
        expect(resumenDeAvisos(avisos, quienes)).toEqual([
          'empleado:APP',
          'empleado:CORREO',
          'finanzas:APP',
          'finanzas:CORREO',
          'tesoreria:APP',
          'tesoreria:CORREO',
        ]);
        const estado = (u: { id: string }, canal: string) =>
          avisos.find((a) => a.usuario_id === u.id && a.canal === canal)?.estado_envio;
        for (const [nombre, usuario] of Object.entries(quienes)) {
          expect(estado(usuario, 'APP')).toBe('ENVIADO'); // la bandeja sigue visible
          if (nombre === quienFalla) {
            expect(estado(usuario, 'CORREO')).toBe('FALLIDO');
            expect(ctx.encolador.para(usuario)).toHaveLength(0);
          } else {
            expect(estado(usuario, 'CORREO')).toBe('PENDIENTE');
            expect(
              ctx.encolador.para(usuario).filter((t) => t.evento === 'solicitud_aprobada'),
            ).toHaveLength(1);
          }
        }
      },
    );

    it('si falla el encolado de todos, ninguna fila queda PENDIENTE para siempre', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      ctx.encolador.fallarSiempre = true;
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const filas = (await avisosDeSolicitud(pool, s.id)).filter((a) => a.canal === 'CORREO');
      expect(filas).toHaveLength(1);
      expect(filas.every((f) => f.estado_envio === 'FALLIDO')).toBe(true);
    });

    it.each([['tesoreria'], ['finanzas'], ['empleado']] as const)(
      'si falla el insert de %s, los demás reciben su aviso (APP y CORREO)',
      async (quienFalla) => {
        const e = await empresaConReglas(pool, 'GRANDE');
        const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
        const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
        const original = pool.query.bind(pool) as (...a: unknown[]) => unknown;
        jest.spyOn(pool, 'query').mockImplementation(((...args: unknown[]) => {
          const [sql, params] = args as [string, unknown[]];
          if (/INSERT INTO notificacion/.test(sql) && params[1] === quienes[quienFalla].id) {
            return Promise.reject(new Error('fallo del insert'));
          }
          return original(...args);
        }) as never);

        await expect(
          ctx.deps.bus.publicar(eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada')),
        ).resolves.toBeUndefined();
        jest.restoreAllMocks();

        const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
        const esperados = Object.keys(quienes)
          .filter((nombre) => nombre !== quienFalla)
          .flatMap((nombre) => [`${nombre}:APP`, `${nombre}:CORREO`])
          .sort();
        expect(resumenDeAvisos(avisos, quienes)).toEqual(esperados);
      },
    );

    it('si falla todo el insert, la operación de CU-01 no se ve afectada', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const original = pool.query.bind(pool) as (...a: unknown[]) => unknown;
      jest
        .spyOn(pool, 'query')
        .mockImplementation(((...args: unknown[]) =>
          /INSERT INTO notificacion/.test(String(args[0]))
            ? Promise.reject(new Error('base caída'))
            : original(...args)) as never);

      const r = await aprobar(e.rrhh, s.id);
      jest.restoreAllMocks();
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('PAGO_INSTRUIDO');
      expect(await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada')).toHaveLength(0);
    });

    it('si no se pueden consultar las reglas, publicar no rechaza y no se crean avisos', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      jest.spyOn(ctx.deps.empresas, 'listarReglas').mockRejectedValue(new Error('CU-02 caído'));
      await expect(
        ctx.deps.bus.publicar(eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada')),
      ).resolves.toBeUndefined();
      expect(await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada')).toHaveLength(0);
    });

    it('si un rol no se puede resolver, los demás destinatarios sí reciben', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const original = ctx.deps.empresas.listarUsuariosPorRol.bind(ctx.deps.empresas);
      jest
        .spyOn(ctx.deps.empresas, 'listarUsuariosPorRol')
        .mockImplementation((empresaId, rol) =>
          rol === 'TESORERIA' ? Promise.reject(new Error('fallo')) : original(empresaId, rol),
        );
      await ctx.deps.bus.publicar(
        eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada'),
      );
      const quienes = { tesoreria: e.tesoreria, finanzas: e.finanzas, empleado: s.usuario };
      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      expect(resumenDeAvisos(avisos, quienes)).toEqual([
        'empleado:APP',
        'empleado:CORREO',
        'finanzas:APP',
        'finanzas:CORREO',
      ]);
    });

    it('si CU-03 no responde, el aviso sale sin el nombre del empleado', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      jest.spyOn(ctx.deps.empleados, 'obtenerEmpleado').mockRejectedValue(new Error('CU-03 caído'));
      await ctx.deps.bus.publicar(
        eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada'),
      );
      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      const deTesoreria = avisos.find((a) => a.usuario_id === e.tesoreria.id && a.canal === 'APP')!;
      expect(deTesoreria.mensaje).toContain('de un empleado por 750,00 VES');
      expect(avisos).toHaveLength(6);
    });

    it('si CU-01 no devuelve la solicitud, el aviso sale sin montos ni "null"', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      jest.spyOn(ctx.deps.solicitudes, 'obtenerSolicitud').mockResolvedValue(null);
      await ctx.deps.bus.publicar(
        eventoDe(e.id, s.id, s.usuario.empleadoId!, 'solicitud_aprobada'),
      );
      const avisos = await avisosDeSolicitud(pool, s.id, 'solicitud_aprobada');
      expect(avisos).toHaveLength(6);
      for (const a of avisos) {
        expect(a.mensaje).not.toMatch(/null|undefined|NaN|VES/);
      }
    });

    it('una empresa inexistente no avisa a nadie y no lanza', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const antes = (await avisosDeSolicitud(pool, s.id)).length;
      await expect(
        ctx.deps.bus.publicar(
          eventoDe(
            '99999999-9999-4999-8999-999999999999',
            s.id,
            s.usuario.empleadoId!,
            'pago_confirmado',
          ),
        ),
      ).resolves.toBeUndefined();
      expect(await avisosDeSolicitud(pool, s.id)).toHaveLength(antes);
    });

    it('un evento de una solicitud que no existe no lanza ni avisa', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      const fantasma = '88888888-8888-4888-8888-888888888888';
      await expect(
        ctx.deps.bus.publicar(
          eventoDe(e.id, fantasma, s.usuario.empleadoId!, 'solicitud_aprobada'),
        ),
      ).resolves.toBeUndefined();
      expect(await avisosDeSolicitud(pool, fantasma)).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe('API de la bandeja', () => {
    let empresa: Awaited<ReturnType<typeof prepararEmpresa>>;
    let ana: Awaited<ReturnType<typeof nuevoEmpleado>>;
    let otraEmpresa: Awaited<ReturnType<typeof prepararEmpresa>>;

    beforeAll(async () => {
      empresa = await prepararEmpresa(pool, 'GRANDE');
      otraEmpresa = await prepararEmpresa(pool, 'PYME');
      ana = await nuevoEmpleado(pool, empresa.id);
    });

    const aviso = (usuarioId: string, extra: Parameters<typeof insertarAviso>[1] | object = {}) =>
      insertarAviso(pool, { empresaId: empresa.id, usuarioId, ...extra });

    it('lista solo los avisos APP del propio usuario, del más nuevo al más viejo, con el total de no leídas', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      const vieja = await aviso(u.id, { fechaCreacion: '2026-10-01T10:00:00Z', leida: true });
      const media = await aviso(u.id, { fechaCreacion: '2026-10-02T10:00:00Z' });
      const nueva = await aviso(u.id, { fechaCreacion: '2026-10-03T10:00:00Z' });
      await aviso(u.id, { canal: 'CORREO' }); // el correo no es de la bandeja
      await aviso(ana.id); // de otra persona, misma empresa
      await insertarAviso(pool, { empresaId: otraEmpresa.id, usuarioId: otraEmpresa.rrhh.id });

      const r = await ctx.como(u).get('/notificaciones');
      expect(r.status).toBe(200);
      expect(r.body.datos.map((n: { id: string }) => n.id)).toEqual([nueva, media, vieja]);
      expect(r.body).toMatchObject({ pagina: 1, tamanoPagina: 20, total: 3, noLeidas: 2 });
    });

    it('cada aviso tiene exactamente la forma de Notificacion del OpenAPI', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      const s = await solicitudNueva(ctx, pool, empresa.id, empresa.tipoId);
      const id = await aviso(u.id, {
        solicitudId: s.id,
        evento: 'solicitud_aprobada',
        titulo: 'Tu solicitud fue aprobada',
        fechaCreacion: '2026-10-05T12:30:00Z',
      });
      const r = await ctx.como(u).get('/notificaciones');
      expect(r.body.datos[0]).toEqual({
        id,
        usuarioId: u.id,
        solicitudId: s.id,
        evento: 'solicitud_aprobada',
        canal: 'APP',
        titulo: 'Tu solicitud fue aprobada',
        mensaje: 'Texto del aviso de prueba.',
        estadoEnvio: 'ENVIADO',
        leida: false,
        fechaCreacion: '2026-10-05T12:30:00.000Z',
      });
    });

    it('un aviso sin solicitud muestra solicitudId null', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      await aviso(u.id);
      const r = await ctx.como(u).get('/notificaciones');
      expect(r.body.datos[0].solicitudId).toBeNull();
    });

    it('pagina y devuelve el total aunque la página pedida esté fuera de rango', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      const ids: string[] = [];
      for (let i = 1; i <= 5; i++) {
        ids.push(await aviso(u.id, { fechaCreacion: `2026-09-0${i}T10:00:00Z` }));
      }
      const cliente = ctx.como(u);
      const p1 = await cliente.get('/notificaciones?pagina=1&tamanoPagina=2');
      const p3 = await cliente.get('/notificaciones?pagina=3&tamanoPagina=2');
      const p9 = await cliente.get('/notificaciones?pagina=9&tamanoPagina=2');
      expect(p1.body.datos.map((n: { id: string }) => n.id)).toEqual([ids[4], ids[3]]);
      expect(p3.body.datos.map((n: { id: string }) => n.id)).toEqual([ids[0]]);
      expect(p9.body).toMatchObject({
        datos: [],
        pagina: 9,
        tamanoPagina: 2,
        total: 5,
        noLeidas: 5,
      });
    });

    it('a igual fecha el orden es estable (por id descendente)', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      for (let i = 0; i < 4; i++) await aviso(u.id, { fechaCreacion: '2026-09-10T10:00:00Z' });
      const r = await ctx.como(u).get('/notificaciones');
      const ids = r.body.datos.map((n: { id: string }) => n.id);
      expect(ids).toEqual([...ids].sort().reverse());
    });

    it('filtra por leída y las no leídas no dependen del filtro', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      await aviso(u.id, { leida: true });
      await aviso(u.id, { leida: true });
      await aviso(u.id);
      const cliente = ctx.como(u);
      const sinLeer = await cliente.get('/notificaciones?leida=false');
      const leidas = await cliente.get('/notificaciones?leida=true');
      expect(sinLeer.body).toMatchObject({ total: 1, noLeidas: 1 });
      expect(sinLeer.body.datos.every((n: { leida: boolean }) => !n.leida)).toBe(true);
      expect(leidas.body).toMatchObject({ total: 2, noLeidas: 1 });
      expect(leidas.body.datos.every((n: { leida: boolean }) => n.leida)).toBe(true);
    });

    it('una bandeja vacía responde 200 con ceros', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      const r = await ctx.como(u).get('/notificaciones');
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ datos: [], pagina: 1, tamanoPagina: 20, total: 0, noLeidas: 0 });
    });

    it.each([['leida=quizas'], ['leida=1'], ['pagina=0'], ['tamanoPagina=101'], ['pagina=abc']])(
      'la consulta inválida "%s" responde 400 VALIDACION',
      async (consulta) => {
        const r = await ctx.como(ana).get(`/notificaciones?${consulta}`);
        expect(r.status).toBe(400);
        expect(r.body.codigo).toBe('VALIDACION');
      },
    );

    it('sin token responde 401', async () => {
      expect((await request(ctx.app).get('/api/notificaciones')).status).toBe(401);
      const id = await aviso(ana.id);
      expect((await request(ctx.app).patch(`/api/notificaciones/${id}/leida`)).status).toBe(401);
    });

    it('el administrador de la plataforma (sin empresa) recibe una página vacía', async () => {
      const admin = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
      const r = await ctx.como(admin).get('/notificaciones');
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ datos: [], pagina: 1, tamanoPagina: 20, total: 0, noLeidas: 0 });
    });

    it('cada rol de la empresa ve su propia bandeja', async () => {
      for (const u of [empresa.rrhh, empresa.tesoreria, empresa.finanzas]) {
        const id = await aviso(u.id);
        const r = await ctx.como(u).get('/notificaciones');
        expect(r.body.datos.map((n: { id: string }) => n.id)).toContain(id);
        expect(r.body.datos.every((n: { usuarioId: string }) => n.usuarioId === u.id)).toBe(true);
      }
    });

    // --- marcar como leída ---
    it('marca un aviso como leída y baja el contador; repetirlo no cambia nada', async () => {
      const u = await nuevoEmpleado(pool, empresa.id);
      const id = await aviso(u.id);
      await aviso(u.id);
      const cliente = ctx.como(u);

      const primera = await cliente.patch(`/notificaciones/${id}/leida`);
      expect(primera.status).toBe(200);
      expect(primera.body).toMatchObject({ id, usuarioId: u.id, canal: 'APP', leida: true });
      const segunda = await cliente.patch(`/notificaciones/${id}/leida`);
      expect(segunda.status).toBe(200);
      expect(segunda.body).toEqual(primera.body);

      const lista = await cliente.get('/notificaciones');
      expect(lista.body.noLeidas).toBe(1);
      const { rows } = await pool.query('SELECT leida FROM notificacion WHERE id = $1', [id]);
      expect(rows[0].leida).toBe(true);
    });

    it('el aviso de otra persona de la misma empresa responde 403 y no se modifica', async () => {
      const id = await aviso(ana.id);
      const r = await ctx.como(empresa.rrhh).patch(`/notificaciones/${id}/leida`);
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('ACCESO_DENEGADO');
      const { rows } = await pool.query('SELECT leida FROM notificacion WHERE id = $1', [id]);
      expect(rows[0].leida).toBe(false);
    });

    it('el aviso de otra empresa responde 403 y no se modifica', async () => {
      const id = await aviso(ana.id);
      const r = await ctx.como(otraEmpresa.rrhh).patch(`/notificaciones/${id}/leida`);
      expect(r.status).toBe(403);
      const { rows } = await pool.query('SELECT leida FROM notificacion WHERE id = $1', [id]);
      expect(rows[0].leida).toBe(false);
      // y en su lista no aparece
      const lista = await ctx.como(otraEmpresa.rrhh).get('/notificaciones?tamanoPagina=100');
      expect(lista.body.datos.map((n: { id: string }) => n.id)).not.toContain(id);
    });

    it('el administrador de la plataforma tampoco puede marcar avisos ajenos', async () => {
      const admin = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
      const id = await aviso(ana.id);
      expect((await ctx.como(admin).patch(`/notificaciones/${id}/leida`)).status).toBe(403);
    });

    it('un aviso inexistente o un id mal formado responden 404', async () => {
      const cliente = ctx.como(ana);
      const inexistente = await cliente.patch(
        '/notificaciones/77777777-7777-4777-8777-777777777777/leida',
      );
      expect(inexistente.status).toBe(404);
      expect(inexistente.body.codigo).toBe('NO_ENCONTRADO');
      expect((await cliente.patch('/notificaciones/no-es-un-id/leida')).status).toBe(404);
    });

    it('un aviso de correo (no de la bandeja) responde 404, aunque sea del usuario', async () => {
      const id = await aviso(ana.id, { canal: 'CORREO' });
      expect((await ctx.como(ana).patch(`/notificaciones/${id}/leida`)).status).toBe(404);
    });

    it('integración: el aviso creado por el flujo real aparece en la bandeja del empleado', async () => {
      const e = await empresaConReglas(pool, 'GRANDE');
      const s = await solicitudNueva(ctx, pool, e.id, e.tipoId);
      await aprobar(e.rrhh, s.id);

      const lista = await ctx.como(s.usuario).get('/notificaciones');
      expect(lista.body.total).toBe(1);
      expect(lista.body.noLeidas).toBe(1);
      expect(lista.body.datos[0]).toMatchObject({
        solicitudId: s.id,
        evento: 'solicitud_aprobada',
        titulo: 'Tu solicitud fue aprobada',
        canal: 'APP',
        estadoEnvio: 'ENVIADO',
        leida: false,
      });
      const leida = await ctx
        .como(s.usuario)
        .patch(`/notificaciones/${lista.body.datos[0].id}/leida`);
      expect(leida.body.leida).toBe(true);
      expect((await ctx.como(s.usuario).get('/notificaciones')).body.noLeidas).toBe(0);
      // RRHH no ve el aviso del empleado, solo el suyo.
      const deRrhh = await ctx.como(e.rrhh).get('/notificaciones');
      expect(deRrhh.body.datos.map((n: { evento: string }) => n.evento)).toEqual([
        'solicitud_en_revision',
      ]);
    });
  });
});
