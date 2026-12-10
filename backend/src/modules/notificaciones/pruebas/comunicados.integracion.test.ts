/**
 * Suite de integración de las notificaciones de RRHH al personal (comunicados), contra
 * PostgreSQL real: crear, consultar, modificar y eliminar, con aislamiento entre empresas.
 *
 * Diagramas: componentes (33), notificaciones/pruebas (src > modules > notificaciones).
 */
import request from 'supertest';
import {
  appCu02,
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  type BdTemporal,
  type UsuarioPrueba,
} from '../../../../tests/ayudantes-bd';

/**
 * Épica Gestión de notificaciones (Brief v1.1): RRHH crea, consulta, modifica y elimina
 * notificaciones para todo el personal de su empresa (issues #65 a #68).
 */
describirConBd('Gestión de notificaciones: notificaciones de RRHH al personal', () => {
  let bd: BdTemporal;
  let empresaA: string;
  let empresaB: string;
  let rrhhA: UsuarioPrueba;
  let empleadoA: UsuarioPrueba;
  let tesoreriaA: UsuarioPrueba;
  let rrhhB: UsuarioPrueba;
  let empleadoB: UsuarioPrueba;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    empresaA = await insertarEmpresa(bd.pool);
    empresaB = await insertarEmpresa(bd.pool, 'PYME');
    rrhhA = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaA);
    empleadoA = await insertarUsuario(bd.pool, 'EMPLEADO', empresaA);
    tesoreriaA = await insertarUsuario(bd.pool, 'TESORERIA', empresaA);
    await insertarUsuario(bd.pool, 'EMPLEADO', empresaA, { activo: false });
    rrhhB = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresaB);
    empleadoB = await insertarUsuario(bd.pool, 'EMPLEADO', empresaB);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  const auth = (u: UsuarioPrueba) => `Bearer ${tokenDe(u)}`;

  async function crear(u: UsuarioPrueba, cuerpo: Record<string, unknown>) {
    const ctx = appCu02(bd.pool);
    const res = await request(ctx.app)
      .post('/api/comunicados')
      .set('Authorization', auth(u))
      .send(cuerpo);
    return { ...ctx, res };
  }

  describe('Crear notificación (#65)', () => {
    it('RRHH la crea: 201, llega a las personas activas de su empresa y queda en la auditoría', async () => {
      const { res, correo } = await crear(rrhhA, {
        titulo: '  Pago de utilidades ',
        mensaje: 'El 15 de diciembre se pagan las utilidades.',
      });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        titulo: 'Pago de utilidades',
        mensaje: 'El 15 de diciembre se pagan las utilidades.',
        autorId: rrhhA.id,
        fechaEdicion: null,
        destinatarios: 2, // empleado y tesorería activos; no el autor ni el inactivo
        lecturas: 0,
      });

      // Por correo, a cada destinatario (en segundo plano).
      await new Promise((r) => setTimeout(r, 20));
      expect(correo.enviados.map((c) => c.para).sort()).toEqual(
        [empleadoA.email, tesoreriaA.email].sort(),
      );
      expect(correo.enviados[0].asunto).toBe('ALFA: Pago de utilidades');

      const audit = await bd.pool.query(
        `SELECT accion, entidad, usuario_id FROM registro_auditoria WHERE entidad_id = $1`,
        [res.body.id],
      );
      expect(audit.rows).toEqual([
        { accion: 'COMUNICADO_CREADO', entidad: 'comunicado', usuario_id: rrhhA.id },
      ]);
    });

    it.each([
      ['sin título', { titulo: '   ', mensaje: 'Hola' }],
      ['sin mensaje', { titulo: 'Aviso', mensaje: '' }],
      ['un campo de más', { titulo: 'Aviso', mensaje: 'Hola', empresaId: 'x' }],
      ['un título muy largo', { titulo: 'x'.repeat(201), mensaje: 'Hola' }],
    ])('rechaza %s (400)', async (_caso, cuerpo) => {
      const { res } = await crear(rrhhA, cuerpo);
      expect(res.status).toBe(400);
    });

    it.each(['EMPLEADO', 'TESORERIA'] as const)(
      '%s no puede crear notificaciones (403)',
      async (rol) => {
        const usuario = rol === 'EMPLEADO' ? empleadoA : tesoreriaA;
        const { res } = await crear(usuario, { titulo: 'Aviso', mensaje: 'Hola' });
        expect(res.status).toBe(403);
      },
    );
  });

  describe('Consultar notificación (#66)', () => {
    it('cada persona ve las de su empresa, sabe cuáles no leyó y RRHH ve cuántos la leyeron', async () => {
      const { app } = appCu02(bd.pool);
      const nueva = (
        await request(app)
          .post('/api/comunicados')
          .set('Authorization', auth(rrhhA))
          .send({ titulo: 'Jornada especial', mensaje: 'El viernes se trabaja medio día.' })
      ).body;

      const bandeja = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(empleadoA));
      expect(bandeja.status).toBe(200);
      expect(bandeja.body.datos[0]).toMatchObject({ id: nueva.id, leido: false });
      const noLeidos = bandeja.body.noLeidos;
      expect(noLeidos).toBeGreaterThan(0);

      const leida = await request(app)
        .patch(`/api/comunicados/${nueva.id}/leido`)
        .set('Authorization', auth(empleadoA));
      expect(leida.status).toBe(200);
      expect(leida.body.leido).toBe(true);
      // Marcarla otra vez no cambia nada.
      await request(app)
        .patch(`/api/comunicados/${nueva.id}/leido`)
        .set('Authorization', auth(empleadoA))
        .expect(200);

      const despues = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(empleadoA));
      expect(despues.body.noLeidos).toBe(noLeidos - 1);

      const enviadas = await request(app).get('/api/comunicados').set('Authorization', auth(rrhhA));
      expect(enviadas.status).toBe(200);
      expect(enviadas.body.datos.find((c: { id: string }) => c.id === nueva.id)).toMatchObject({
        lecturas: 1,
        destinatarios: 2,
      });
    });

    it('otra empresa no ve ni marca las notificaciones de A (RN-13)', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'Solo A', mensaje: 'Interno' });
      const deB = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(empleadoB));
      expect(deB.body.datos.map((c: { id: string }) => c.id)).not.toContain(res.body.id);
      const enviadasB = await request(app)
        .get('/api/comunicados')
        .set('Authorization', auth(rrhhB));
      expect(enviadasB.body.datos.map((c: { id: string }) => c.id)).not.toContain(res.body.id);
      await request(app)
        .patch(`/api/comunicados/${res.body.id}/leido`)
        .set('Authorization', auth(empleadoB))
        .expect(404);
    });

    it('quien la escribe no la recibe en su propia bandeja', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'De RRHH', mensaje: 'Para todos' });
      const propia = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(rrhhA));
      expect(propia.body.datos.map((c: { id: string }) => c.id)).not.toContain(res.body.id);
      expect(propia.body.total).toBe(propia.body.datos.length);
      expect(propia.body.noLeidos).toBe(0);
    });

    it('solo RRHH consulta las enviadas (403 para el empleado)', async () => {
      const { app } = appCu02(bd.pool);
      await request(app).get('/api/comunicados').set('Authorization', auth(empleadoA)).expect(403);
    });
  });

  describe('Modificar notificación (#67)', () => {
    it('RRHH corrige el mensaje: se ve la versión nueva, marcada como editada, y se audita', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'Reunión', mensaje: 'Lunes a las 9' });
      const cambio = await request(app)
        .put(`/api/comunicados/${res.body.id}`)
        .set('Authorization', auth(rrhhA))
        .send({ mensaje: 'Lunes a las 10' });
      expect(cambio.status).toBe(200);
      expect(cambio.body).toMatchObject({ titulo: 'Reunión', mensaje: 'Lunes a las 10' });
      expect(cambio.body.fechaEdicion).not.toBeNull();

      const bandeja = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(empleadoA));
      expect(bandeja.body.datos.find((c: { id: string }) => c.id === res.body.id)).toMatchObject({
        mensaje: 'Lunes a las 10',
        fechaEdicion: cambio.body.fechaEdicion,
      });

      const audit = await bd.pool.query(
        `SELECT accion, detalle FROM registro_auditoria WHERE entidad_id = $1 ORDER BY id`,
        [res.body.id],
      );
      expect(audit.rows.map((a) => a.accion)).toEqual([
        'COMUNICADO_CREADO',
        'COMUNICADO_MODIFICADO',
      ]);
      expect(audit.rows[1].detalle).toEqual({ campos: ['mensaje'] });
    });

    it('sin cambios: 400; de otra empresa: 404; un empleado: 403', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'Aviso', mensaje: 'Hola' });
      const ruta = `/api/comunicados/${res.body.id}`;
      await request(app).put(ruta).set('Authorization', auth(rrhhA)).send({}).expect(400);
      await request(app)
        .put(ruta)
        .set('Authorization', auth(rrhhB))
        .send({ titulo: 'X' })
        .expect(404);
      await request(app)
        .put(ruta)
        .set('Authorization', auth(empleadoA))
        .send({ titulo: 'X' })
        .expect(403);
    });
  });

  describe('Eliminar notificación (#68)', () => {
    it('RRHH la elimina: deja de verse en las bandejas, no se borra de la base y se audita', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'Por error', mensaje: 'Ignorar' });
      await request(app)
        .delete(`/api/comunicados/${res.body.id}`)
        .set('Authorization', auth(rrhhA))
        .expect(204);

      const bandeja = await request(app)
        .get('/api/comunicados/recibidos')
        .set('Authorization', auth(empleadoA));
      expect(bandeja.body.datos.map((c: { id: string }) => c.id)).not.toContain(res.body.id);
      const enviadas = await request(app).get('/api/comunicados').set('Authorization', auth(rrhhA));
      expect(enviadas.body.datos.map((c: { id: string }) => c.id)).not.toContain(res.body.id);

      const enBd = await bd.pool.query(`SELECT fecha_eliminacion FROM comunicado WHERE id = $1`, [
        res.body.id,
      ]);
      expect(enBd.rows[0].fecha_eliminacion).not.toBeNull();
      const audit = await bd.pool.query(
        `SELECT accion FROM registro_auditoria WHERE entidad_id = $1 ORDER BY id`,
        [res.body.id],
      );
      expect(audit.rows.map((a) => a.accion)).toEqual([
        'COMUNICADO_CREADO',
        'COMUNICADO_ELIMINADO',
      ]);

      // Ya eliminada: no se puede volver a eliminar ni modificar.
      await request(app)
        .delete(`/api/comunicados/${res.body.id}`)
        .set('Authorization', auth(rrhhA))
        .expect(404);
    });

    it('otra empresa no puede eliminarla (404) y un empleado tampoco (403)', async () => {
      const { app, res } = await crear(rrhhA, { titulo: 'Importante', mensaje: 'No borrar' });
      await request(app)
        .delete(`/api/comunicados/${res.body.id}`)
        .set('Authorization', auth(rrhhB))
        .expect(404);
      await request(app)
        .delete(`/api/comunicados/${res.body.id}`)
        .set('Authorization', auth(empleadoA))
        .expect(403);
    });
  });
});
