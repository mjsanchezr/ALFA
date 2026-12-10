// Pruebas de integración (PostgreSQL temporal) de la gestión de empresas por el administrador de
// Qué prueba: shared/src/index.ts.
// Diagramas: componentes (33), empresas/pruebas (src > modules > empresas).
// la plataforma: registro con configuración inicial, modificación, desactivación y tipos de anticipo.
import request from 'supertest';
import { DESTINATARIOS_POR_DEFECTO, EVENTOS_DOMINIO } from '@alfa/shared';
import {
  appCu02,
  crearBdTemporal,
  describirConBd,
  insertarEmpresa,
  insertarUsuario,
  tokenDe,
  tokenDelCorreo,
  type BdTemporal,
  type UsuarioPrueba,
} from '../../../../tests/ayudantes-bd';

// RIF aleatorio con el formato J-########-#, para no chocar con la restricción de RIF único.
const rifUnico = () => `J-${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}-3`;

/** Issue #10 — Registrar, modificar, desactivar y consultar empresas (UC-02.1, RF-EMR-01/02). */
describirConBd('CU-02 empresas (PostgreSQL)', () => {
  let bd: BdTemporal;
  let plataforma: UsuarioPrueba;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    plataforma = await insertarUsuario(bd.pool, 'ADMIN_PLATAFORMA', null);
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  // Cuerpo válido para registrar una empresa; el correo del administrador va en mayúsculas para probar su normalización.
  const nuevaEmpresa = (perfil: 'GRANDE' | 'PYME' = 'GRANDE') => ({
    nombre: 'Industrias Prueba C.A.',
    rif: rifUnico(),
    perfil,
    adminRrhh: { email: `RRHH.${Math.floor(Math.random() * 1e9)}@prueba.demo` },
  });

  // Registra una empresa con la API como ADMIN_PLATAFORMA y devuelve la respuesta, el contexto de la app y los datos enviados.
  async function registrar(perfil: 'GRANDE' | 'PYME' = 'GRANDE') {
    const ctx = appCu02(bd.pool);
    const datos = nuevaEmpresa(perfil);
    const res = await request(ctx.app)
      .post('/api/empresas')
      .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
      .send(datos);
    return { ...ctx, res, datos };
  }

  describe('POST /empresas', () => {
    it.each(['GRANDE', 'PYME'] as const)(
      'empresa %s: crea el tipo prestaciones, las reglas por defecto y el primer RRHH',
      async (perfil) => {
        const { app, res, datos, correo } = await registrar(perfil);
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({
          nombre: datos.nombre,
          rif: datos.rif,
          perfil,
          moneda: 'VES',
          activa: true,
        });
        const id = res.body.id as string;

        const tipos = await bd.pool.query(
          `SELECT codigo, tope_porcentaje, causales_permitidas FROM tipo_anticipo WHERE empresa_id = $1`,
          [id],
        );
        expect(tipos.rows).toEqual([
          {
            codigo: 'PRESTACIONES',
            tope_porcentaje: '75.00',
            causales_permitidas: ['VIVIENDA', 'LIBERACION_HIPOTECA', 'EDUCACION', 'SALUD'],
          },
        ]);

        const reglas = await bd.pool.query<{ evento: string; rol_destinatario: string }>(
          `SELECT DISTINCT evento, rol_destinatario FROM regla_notificacion WHERE empresa_id = $1`,
          [id],
        );
        for (const evento of EVENTOS_DOMINIO) {
          const roles = reglas.rows
            .filter((r) => r.evento === evento)
            .map((r) => r.rol_destinatario)
            .sort();
          expect(roles).toEqual([...DESTINATARIOS_POR_DEFECTO[perfil][evento]].sort());
        }

        const admins = await bd.pool.query(`SELECT email, rol FROM usuario WHERE empresa_id = $1`, [
          id,
        ]);
        expect(admins.rows).toEqual([
          { email: datos.adminRrhh.email.toLowerCase(), rol: 'ADMIN_RRHH' },
        ]);

        // El RRHH recibe un correo para definir su clave y con ella puede entrar.
        await new Promise((r) => setImmediate(r));
        expect(correo.enviados[0].para).toBe(datos.adminRrhh.email.toLowerCase());
        const token = tokenDelCorreo(correo.enviados[0]);
        await request(app)
          .post('/api/auth/restablecer-clave')
          .send({ token, clave: 'ClaveRrhh2026' })
          .expect(204);
        const login = await request(app)
          .post('/api/auth/login')
          .send({ email: datos.adminRrhh.email, clave: 'ClaveRrhh2026' });
        expect(login.status).toBe(200);
        expect(login.body.usuario).toMatchObject({ rol: 'ADMIN_RRHH', empresaId: id });
      },
    );

    it('RIF duplicado → 409 y no deja nada a medias', async () => {
      const primera = await registrar();
      const { app } = appCu02(bd.pool);
      const repetida = { ...nuevaEmpresa(), rif: primera.datos.rif };
      const res = await request(app)
        .post('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send(repetida);
      expect(res.status).toBe(409);
      expect(res.body.codigo).toBe('DUPLICADO');
      const usuarios = await bd.pool.query(`SELECT 1 FROM usuario WHERE email = $1`, [
        repetida.adminRrhh.email.toLowerCase(),
      ]);
      expect(usuarios.rowCount).toBe(0);
    });

    it('correo del RRHH ya registrado → 409 y la empresa no se crea', async () => {
      const primera = await registrar();
      const { app } = appCu02(bd.pool);
      const otra = { ...nuevaEmpresa(), adminRrhh: primera.datos.adminRrhh };
      const res = await request(app)
        .post('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send(otra);
      expect(res.status).toBe(409);
      const empresas = await bd.pool.query(`SELECT 1 FROM empresa WHERE rif = $1`, [otra.rif]);
      expect(empresas.rowCount).toBe(0);
    });

    it('valida RIF y perfil (400) y solo lo hace el administrador de la plataforma (403)', async () => {
      const { app } = appCu02(bd.pool);
      const invalido = await request(app)
        .post('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send({ ...nuevaEmpresa(), rif: '12345', perfil: 'MEDIANA' });
      expect(invalido.status).toBe(400);

      const empresa = await insertarEmpresa(bd.pool);
      const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresa);
      const prohibido = await request(app)
        .post('/api/empresas')
        .set('Authorization', `Bearer ${tokenDe(rrhh)}`)
        .send(nuevaEmpresa());
      expect(prohibido.status).toBe(403);
    });
  });

  describe('consultar, modificar y desactivar', () => {
    it('lista empresas paginadas con filtro por estado', async () => {
      const { res } = await registrar();
      const { app } = appCu02(bd.pool);
      const pagina = await request(app)
        .get('/api/empresas?tamanoPagina=1&activa=true')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`);
      expect(pagina.status).toBe(200);
      expect(pagina.body.datos).toHaveLength(1);
      expect(pagina.body.total).toBeGreaterThanOrEqual(1);
      expect(pagina.body.tamanoPagina).toBe(1);

      const todas = await request(app)
        .get('/api/empresas?tamanoPagina=100')
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`);
      expect(todas.body.datos.map((e: { id: string }) => e.id)).toContain(res.body.id);
    });

    it('RRHH consulta su empresa, pero no otra (403)', async () => {
      const { app } = appCu02(bd.pool);
      const a = await insertarEmpresa(bd.pool);
      const b = await insertarEmpresa(bd.pool, 'PYME');
      const rrhhA = await insertarUsuario(bd.pool, 'ADMIN_RRHH', a);
      const propia = await request(app)
        .get(`/api/empresas/${a}`)
        .set('Authorization', `Bearer ${tokenDe(rrhhA)}`);
      const ajena = await request(app)
        .get(`/api/empresas/${b}`)
        .set('Authorization', `Bearer ${tokenDe(rrhhA)}`);
      expect(propia.status).toBe(200);
      expect(ajena.status).toBe(403);
    });

    it('empresa inexistente o id mal formado → 404', async () => {
      const { app } = appCu02(bd.pool);
      for (const id of ['00000000-0000-4000-8000-000000000000', 'no-es-uuid']) {
        const res = await request(app)
          .get(`/api/empresas/${id}`)
          .set('Authorization', `Bearer ${tokenDe(plataforma)}`);
        expect(res.status).toBe(404);
      }
    });

    it('modifica nombre, perfil y moneda, y lo audita', async () => {
      const { res } = await registrar();
      const { app } = appCu02(bd.pool);
      const mod = await request(app)
        .put(`/api/empresas/${res.body.id}`)
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send({ nombre: 'Nuevo Nombre C.A.', perfil: 'PYME', moneda: 'USD' });
      expect(mod.status).toBe(200);
      expect(mod.body).toMatchObject({
        nombre: 'Nuevo Nombre C.A.',
        perfil: 'PYME',
        moneda: 'USD',
      });

      const noPermitido = await request(app)
        .put(`/api/empresas/${res.body.id}`)
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send({ rif: 'J-00000000-0' });
      expect(noPermitido.status).toBe(400);

      const audit = await bd.pool.query(
        `SELECT accion FROM registro_auditoria WHERE entidad = 'empresa' AND entidad_id = $1 ORDER BY id`,
        [res.body.id],
      );
      expect(audit.rows.map((r) => r.accion)).toEqual(['EMPRESA_REGISTRADA', 'EMPRESA_MODIFICADA']);
    });

    // Brief v1.1 («Acceso por rol»): los usuarios de la empresa solo la consultan; modificarla o
    // darla de baja es del administrador de la plataforma.
    it.each(['ADMIN_RRHH', 'TESORERIA', 'FINANZAS', 'EMPLEADO'] as const)(
      '%s no modifica ni da de baja su empresa (403): nada cambia ni se audita',
      async (rol) => {
        const { res } = await registrar();
        const { app } = appCu02(bd.pool);
        const usuario = await insertarUsuario(bd.pool, rol, res.body.id);
        const auth = `Bearer ${tokenDe(usuario)}`;

        const modificar = await request(app)
          .put(`/api/empresas/${res.body.id}`)
          .set('Authorization', auth)
          .send({ nombre: 'Cambio no autorizado C.A.' });
        expect(modificar.status).toBe(403);

        const baja = await request(app)
          .delete(`/api/empresas/${res.body.id}`)
          .set('Authorization', auth);
        expect(baja.status).toBe(403);

        const fila = await bd.pool.query(`SELECT nombre, activa FROM empresa WHERE id = $1`, [
          res.body.id,
        ]);
        expect(fila.rows[0]).toEqual({ nombre: res.body.nombre, activa: true });
        const audit = await bd.pool.query(
          `SELECT accion FROM registro_auditoria WHERE entidad = 'empresa' AND entidad_id = $1`,
          [res.body.id],
        );
        expect(audit.rows.map((r) => r.accion)).toEqual(['EMPRESA_REGISTRADA']);
      },
    );

    it('eliminar = desactivar: el historial se conserva y sus usuarios ya no entran (RN-14)', async () => {
      const { app } = appCu02(bd.pool);
      const empresa = await insertarEmpresa(bd.pool);
      const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', empresa);
      const del = await request(app)
        .delete(`/api/empresas/${empresa}`)
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`);
      expect(del.status).toBe(204);

      const fila = await bd.pool.query(`SELECT activa FROM empresa WHERE id = $1`, [empresa]);
      expect(fila.rows[0].activa).toBe(false);
      const usuarios = await bd.pool.query(`SELECT 1 FROM usuario WHERE empresa_id = $1`, [
        empresa,
      ]);
      expect(usuarios.rowCount).toBe(1);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: rrhh.email, clave: 'Alfa2026!' });
      expect(login.status).toBe(401);

      // Desactivar dos veces no falla.
      await request(app)
        .delete(`/api/empresas/${empresa}`)
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .expect(204);

      // La baja queda una sola vez en la auditoría, a nombre de quien la hizo.
      const audit = await bd.pool.query(
        `SELECT accion, usuario_id FROM registro_auditoria
          WHERE entidad = 'empresa' AND entidad_id = $1`,
        [empresa],
      );
      expect(audit.rows).toEqual([{ accion: 'EMPRESA_DESACTIVADA', usuario_id: plataforma.id }]);
    });
  });

  describe('tipos de anticipo (RF-EMR-02)', () => {
    it('cualquier usuario de la empresa consulta los tipos; el de otra empresa no', async () => {
      const { res } = await registrar();
      const { app } = appCu02(bd.pool);
      const empleado = await insertarUsuario(bd.pool, 'EMPLEADO', res.body.id);
      const tipos = await request(app)
        .get(`/api/empresas/${res.body.id}/tipos-anticipo`)
        .set('Authorization', `Bearer ${tokenDe(empleado)}`);
      expect(tipos.status).toBe(200);
      expect(tipos.body).toEqual([
        expect.objectContaining({
          codigo: 'PRESTACIONES',
          topePorcentaje: '75.00',
          soportesRequeridos: ['PLANILLA', 'PRESUPUESTO'],
          activo: true,
        }),
      ]);

      const otra = await insertarEmpresa(bd.pool);
      const ajeno = await insertarUsuario(bd.pool, 'EMPLEADO', otra);
      const res403 = await request(app)
        .get(`/api/empresas/${res.body.id}/tipos-anticipo`)
        .set('Authorization', `Bearer ${tokenDe(ajeno)}`);
      expect(res403.status).toBe(403);
    });

    it('el administrador de la plataforma activa jornada extendida con tope y luego la desactiva al omitirla', async () => {
      const { res } = await registrar();
      const { app } = appCu02(bd.pool);
      const ruta = `/api/empresas/${res.body.id}/tipos-anticipo`;
      const auth = `Bearer ${tokenDe(plataforma)}`;

      const activar = await request(app)
        .put(ruta)
        .set('Authorization', auth)
        .send([
          { codigo: 'PRESTACIONES', activo: true },
          {
            codigo: 'JORNADA_EXTENDIDA',
            activo: true,
            topeMonto: '150.00',
            soportesRequeridos: ['FACTURA', 'RECIBO'],
          },
        ]);
      expect(activar.status).toBe(200);
      expect(
        activar.body.find((t: { codigo: string }) => t.codigo === 'JORNADA_EXTENDIDA'),
      ).toMatchObject({
        activo: true,
        topeMonto: '150.00',
        soportesRequeridos: ['FACTURA', 'RECIBO'],
      });

      const omitir = await request(app).put(ruta).set('Authorization', auth).send([]);
      expect(omitir.status).toBe(200);
      expect(omitir.body).toEqual([
        expect.objectContaining({ codigo: 'PRESTACIONES', activo: true }),
        expect.objectContaining({ codigo: 'JORNADA_EXTENDIDA', activo: false }),
      ]);

      const audit = await bd.pool.query(
        `SELECT count(*)::int AS n FROM registro_auditoria
          WHERE accion = 'CAMBIO_CONFIG' AND usuario_id = $1 AND empresa_id = $2`,
        [plataforma.id, res.body.id],
      );
      expect(audit.rows[0].n).toBe(2);

      // El último cambio guarda cómo estaban los tipos antes y cómo quedaron.
      const ultimo = await bd.pool.query(
        `SELECT detalle FROM registro_auditoria
          WHERE accion = 'CAMBIO_CONFIG' AND empresa_id = $1 ORDER BY id DESC LIMIT 1`,
        [res.body.id],
      );
      type TipoAuditado = { codigo: string; activo: boolean };
      const { antes, despues } = ultimo.rows[0].detalle as {
        antes: TipoAuditado[];
        despues: TipoAuditado[];
      };
      const jornada = (tipos: TipoAuditado[]) =>
        tipos.find((t) => t.codigo === 'JORNADA_EXTENDIDA');
      expect(jornada(antes)?.activo).toBe(true);
      expect(jornada(despues)?.activo).toBe(false);
    });

    it('RRHH solo consulta los tipos de su empresa: no puede cambiarlos (Brief v1.1)', async () => {
      const { res } = await registrar();
      const { app } = appCu02(bd.pool);
      const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', res.body.id);
      const ruta = `/api/empresas/${res.body.id}/tipos-anticipo`;
      const auth = `Bearer ${tokenDe(rrhh)}`;

      const consulta = await request(app).get(ruta).set('Authorization', auth);
      expect(consulta.status).toBe(200);
      expect(consulta.body).toEqual([expect.objectContaining({ codigo: 'PRESTACIONES' })]);

      const cambio = await request(app)
        .put(ruta)
        .set('Authorization', auth)
        .send([{ codigo: 'PRESTACIONES', activo: true }]);
      expect(cambio.status).toBe(403);
    });

    it.each([
      ['desactivar prestaciones', [{ codigo: 'PRESTACIONES', activo: false }], 'TIPO_OBLIGATORIO'],
      [
        'cambiar causales de prestaciones (RN-06)',
        [{ codigo: 'PRESTACIONES', activo: true, causalesPermitidas: ['VACACIONES'] }],
        'CAUSALES_FIJAS',
      ],
      [
        'quitar el presupuesto de prestaciones (RN-07)',
        [{ codigo: 'PRESTACIONES', activo: true, soportesRequeridos: ['PLANILLA'] }],
        'SOPORTES_FIJOS',
      ],
      [
        'poner tope en monto a prestaciones',
        [{ codigo: 'PRESTACIONES', activo: true, topeMonto: '100.00' }],
        'TOPE_FIJO',
      ],
      [
        'jornada extendida sin tope (RN-11)',
        [{ codigo: 'JORNADA_EXTENDIDA', activo: true }],
        'TOPE_REQUERIDO',
      ],
      [
        'un tipo repetido',
        [
          { codigo: 'VIATICOS', activo: true },
          { codigo: 'VIATICOS', activo: false },
        ],
        'TIPO_DUPLICADO',
      ],
    ])('rechaza %s (400)', async (_caso, cuerpo, codigo) => {
      const empresa = await insertarEmpresa(bd.pool);
      const { app } = appCu02(bd.pool);
      const res = await request(app)
        .put(`/api/empresas/${empresa}/tipos-anticipo`)
        .set('Authorization', `Bearer ${tokenDe(plataforma)}`)
        .send(cuerpo);
      expect(res.status).toBe(400);
      expect(res.body.codigo).toBe(codigo);
    });

    it('RRHH consulta las reglas de aviso de su empresa', async () => {
      const { res } = await registrar('PYME');
      const { app } = appCu02(bd.pool);
      const rrhh = await insertarUsuario(bd.pool, 'ADMIN_RRHH', res.body.id);
      const reglas = await request(app)
        .get(`/api/empresas/${res.body.id}/reglas-notificacion`)
        .set('Authorization', `Bearer ${tokenDe(rrhh)}`);
      expect(reglas.status).toBe(200);
      expect(reglas.body).toContainEqual(
        expect.objectContaining({
          evento: 'solicitud_aprobada',
          rolDestinatario: 'TESORERIA',
          canal: 'CORREO',
        }),
      );
    });
  });
});
