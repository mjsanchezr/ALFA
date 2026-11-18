/**
 * Prueba de integración de CU-01 de punta a punta, por HTTP contra una base de datos temporal:
 * borrador y vista previa del saldo, soportes, envío y procesamiento automático, decisión de RRHH,
 * confirmación de pago, aislamiento por empresa y permisos por rol.
 */

import { PDFDocument } from 'pdf-lib';
import type { Pool } from 'pg';
import { SOPORTE_MAX_BYTES } from '@alfa/shared';
import { ServicioSolicitudesPg } from '..';
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';
import {
  appCu01,
  ARCHIVOS,
  nuevoEmpleado,
  prepararEmpresa,
  solicitudEnviada,
  type EmpresaPrueba,
} from '../../../../tests/ayudantes-solicitudes';
import {
  crearBdTemporal,
  describirConBd,
  insertarUsuario,
  type BdTemporal,
} from '../../../../tests/ayudantes-bd';

describirConBd('CU-01 Gestión de solicitudes de anticipo', () => {
  // Estado compartido por toda la suite: base temporal, contexto de la app y dos empresas de prueba
  // (una GRANDE y una PYME, con tipos de anticipo distintos).
  let bd: BdTemporal;
  let pool: Pool;
  let ctx: ReturnType<typeof appCu01>;
  let grande: EmpresaPrueba;
  let pyme: EmpresaPrueba;

  beforeAll(async () => {
    bd = await crearBdTemporal();
    pool = bd.pool;
    ctx = appCu01(pool);
    grande = await prepararEmpresa(pool, 'GRANDE');
    pyme = await prepararEmpresa(pool, 'PYME');
  }, 60_000);

  afterAll(async () => {
    await bd?.cerrar();
  });

  // Ayudantes de lectura: estado actual en la base, eventos publicados al bus y filas de auditoría.
  const estadoEnBd = async (id: string) =>
    (await pool.query('SELECT estado FROM solicitud_anticipo WHERE id = $1', [id])).rows[0]?.estado;

  const eventos = () => ctx.notificaciones.recibidos.map((e) => `${e.evento}:${e.solicitudId}`);

  const auditoria = async (entidadId: string) =>
    (
      await pool.query<{ accion: string; detalle: Record<string, unknown> }>(
        `SELECT accion, detalle FROM registro_auditoria WHERE entidad_id = $1 ORDER BY id`,
        [entidadId],
      )
    ).rows;

  // ---------------------------------------------------------------------------
  describe('UC-01.1 registrar solicitud (borrador y vista previa)', () => {
    it('crea el borrador con el saldo y el monto aprobable antes de enviar (RF-SOL-01, RF-SOL-02)', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const r = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '500.00',
      });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({
        estado: 'BORRADOR',
        montoSolicitado: '500.00',
        montoAprobable: '500.00',
        montoAjustado: false,
        saldo: { tope: '750.00', montoDisponible: '750.00' },
      });
    });

    it('monto sobre el disponible: se ajusta en vez de rechazar (RN-04)', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const r = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '900.00',
      });
      expect(r.body).toMatchObject({ montoAprobable: '750.00', montoAjustado: true });
    });

    it('editar el borrador recalcula la vista previa', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const { body } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const r = await ana.patch(`/solicitudes/${body.id}`, {
        montoSolicitado: '800.00',
        causal: 'EDUCACION',
      });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({
        causal: 'EDUCACION',
        montoAprobable: '750.00',
        montoAjustado: true,
      });
      expect((await ana.patch(`/solicitudes/${body.id}`, {})).status).toBe(400);
    });

    it('sin consentimiento de datos no puede solicitar (RF-EMR-05)', async () => {
      const sinConsentimiento = ctx.como(await nuevoEmpleado(pool, grande.id, false));
      const r = await sinConsentimiento.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      expect(r.status).toBe(403);
      expect(r.body.codigo).toBe('CONSENTIMIENTO_REQUERIDO');
    });

    it('valida los datos de la planilla', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      for (const monto of ['0.00', '-5', '1.234', 'mil']) {
        const r = await ana.post('/solicitudes', {
          tipoId: grande.tipoId,
          causal: 'SALUD',
          montoSolicitado: monto,
        });
        expect(r.status).toBe(400);
      }
      const otroTipo = await ana.post('/solicitudes', {
        tipoId: pyme.tipoId,
        causal: 'SALUD',
        montoSolicitado: '10.00',
      });
      expect(otroTipo.status).toBe(422);
      expect(otroTipo.body.codigo).toBe('TIPO_NO_DISPONIBLE');
    });

    it('solo un empleado registra solicitudes', async () => {
      const r = await ctx.como(grande.rrhh).post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '10.00',
      });
      expect(r.status).toBe(403);
    });
  });

  // ---------------------------------------------------------------------------
  describe('soportes (RF-SOL-03, RNF-03)', () => {
    it('adjunta, guarda cifrado y solo lo descargan el dueño y RRHH de su empresa', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const ana = ctx.como(usuario);
      const { body: s } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const subida = await ana.subir(
        `/solicitudes/${s.id}/soportes`,
        'PRESUPUESTO',
        ARCHIVOS.pdf,
        'Clínica "La Paz".pdf',
      );
      expect(subida.status).toBe(201);
      expect(subida.body).toMatchObject({
        tipo: 'PRESUPUESTO',
        tipoMime: 'application/pdf',
        nombreArchivo: 'Clínica La Paz.pdf',
      });
      expect(subida.body).not.toHaveProperty('ruta');

      // En el almacén está cifrado.
      const { rows } = await pool.query(
        'SELECT ruta_archivo FROM soporte_documental WHERE id = $1',
        [subida.body.id],
      );
      const guardado = ctx.almacen.objetos.get(rows[0].ruta_archivo)!;
      expect(guardado.includes(ARCHIVOS.pdf)).toBe(false);

      const url = `/solicitudes/${s.id}/soportes/${subida.body.id}`;
      const delDueno = await ana.get(url).buffer(true);
      expect(delDueno.status).toBe(200);
      expect(delDueno.headers['content-type']).toBe('application/pdf');
      expect(delDueno.headers['content-disposition']).toContain("filename*=UTF-8''Cl%C3%ADnica");
      expect(Buffer.from(delDueno.body).equals(ARCHIVOS.pdf)).toBe(true);

      expect((await ctx.como(grande.rrhh).get(url)).status).toBe(200);
      expect((await ctx.como(grande.tesoreria).get(url)).status).toBe(403);
      expect((await ctx.como(await nuevoEmpleado(pool, grande.id)).get(url)).status).toBe(404);
      expect((await ctx.como(pyme.rrhh).get(url)).status).toBe(404);

      const descargas = (await auditoria(subida.body.id)).filter(
        (a) => a.accion === 'DESCARGA_SOPORTE',
      );
      expect(descargas).toHaveLength(2);
    });

    it('rechaza archivos que no son PDF, JPG o PNG y los de más de 10 MB', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const { body: s } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const falso = await ana.subir(
        `/solicitudes/${s.id}/soportes`,
        'PRESUPUESTO',
        ARCHIVOS.texto,
        'virus.pdf',
      );
      expect(falso.status).toBe(400);
      expect(falso.body.codigo).toBe('TIPO_ARCHIVO');

      const grandeArchivo = Buffer.concat([ARCHIVOS.pdf, Buffer.alloc(SOPORTE_MAX_BYTES)]);
      const pesado = await ana.subir(`/solicitudes/${s.id}/soportes`, 'PRESUPUESTO', grandeArchivo);
      expect(pesado.status).toBe(413);

      const planilla = await ana.subir(`/solicitudes/${s.id}/soportes`, 'PLANILLA', ARCHIVOS.pdf);
      expect(planilla.body.codigo).toBe('SOPORTE_GENERADO');

      const sinArchivo = await ana.post(`/solicitudes/${s.id}/soportes`, { tipo: 'PRESUPUESTO' });
      expect(sinArchivo.status).toBe(400);
    });

    it('quita un soporte solo mientras la solicitud es borrador', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const { body: s } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const png = await ana.subir(
        `/solicitudes/${s.id}/soportes`,
        'RECIBO',
        ARCHIVOS.png,
        'recibo.png',
      );
      expect(png.body.tipoMime).toBe('image/png');
      expect((await ana.delete(`/solicitudes/${s.id}/soportes/${png.body.id}`)).status).toBe(204);
      expect((await ana.delete(`/solicitudes/${s.id}/soportes/${png.body.id}`)).status).toBe(404);

      await ana.subir(`/solicitudes/${s.id}/soportes`, 'PRESUPUESTO', ARCHIVOS.pdf);
      const enviada = await ana.post(`/solicitudes/${s.id}/enviar`);
      const presupuesto = enviada.body.soportes.find(
        (x: { tipo: string }) => x.tipo === 'PRESUPUESTO',
      );
      expect((await ana.delete(`/solicitudes/${s.id}/soportes/${presupuesto.id}`)).status).toBe(
        409,
      );
      expect(
        (await ana.subir(`/solicitudes/${s.id}/soportes`, 'RECIBO', ARCHIVOS.png, 'r.png')).status,
      ).toBe(409);
    });
  });

  // ---------------------------------------------------------------------------
  describe('UC-01.2 envío y procesamiento automático — casos de la sección 15.1', () => {
    it('monto dentro del tope → En Revisión, aprobable 500,00, planilla generada y aviso a RRHH', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const r = await solicitudEnviada(ana, grande.tipoId, '500.00');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ estado: 'EN_REVISION', montoAprobable: '500.00' });

      const planilla = r.body.soportes.find((s: { tipo: string }) => s.tipo === 'PLANILLA');
      expect(planilla.tipoMime).toBe('application/pdf');
      const pdf = await ana.get(`/solicitudes/${r.body.id}/soportes/${planilla.id}`).buffer(true);
      expect((await PDFDocument.load(pdf.body)).getPageCount()).toBe(1);

      expect(eventos()).toContain(`solicitud_en_revision:${r.body.id}`);
      const cambios = (await auditoria(r.body.id)).map((a) => a.detalle.accion);
      expect(cambios).toEqual(['ENVIAR', 'VALIDACION_CORRECTA']);
    });

    it('monto igual al tope → aprobable 750,00', async () => {
      const r = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, grande.id)),
        grande.tipoId,
        '750.00',
      );
      expect(r.body).toMatchObject({ estado: 'EN_REVISION', montoAprobable: '750.00' });
    });

    it('monto sobre el tope → aprobable ajustado a 750,00', async () => {
      const r = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, grande.id)),
        grande.tipoId,
        '900.00',
      );
      expect(r.body).toMatchObject({
        estado: 'EN_REVISION',
        montoSolicitado: '900.00',
        montoAprobable: '750.00',
      });
    });

    it('anticipo previo pagado de 300,00 → aprobable 450,00', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      await pool.query(
        `INSERT INTO solicitud_anticipo (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable, estado)
         VALUES ($1, $2, $3, 'SALUD', 300, 300, 'PAGADA')`,
        [grande.id, usuario.empleadoId, grande.tipoId],
      );
      const r = await solicitudEnviada(ctx.como(usuario), grande.tipoId, '600.00');
      expect(r.body.montoAprobable).toBe('450.00');
    });

    it('otra solicitud en revisión por 400,00 → aprobable 350,00', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      expect((await solicitudEnviada(ana, grande.tipoId, '400.00')).body.montoAprobable).toBe(
        '400.00',
      );
      expect((await solicitudEnviada(ana, grande.tipoId, '400.00')).body.montoAprobable).toBe(
        '350.00',
      );
    });

    it('saldo cero → no puede enviarse (RN-05)', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const ana = ctx.como(usuario);
      const { body: s } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      await ana.subir(`/solicitudes/${s.id}/soportes`, 'PRESUPUESTO', ARCHIVOS.pdf);
      // Mientras tanto, otra solicitud consume todo el tope.
      await pool.query(
        `INSERT INTO solicitud_anticipo (empresa_id, empleado_id, tipo_id, causal, monto_solicitado, monto_aprobable, estado)
         VALUES ($1, $2, $3, 'SALUD', 750, 750, 'PAGADA')`,
        [grande.id, usuario.empleadoId, grande.tipoId],
      );
      const r = await ana.post(`/solicitudes/${s.id}/enviar`);
      expect(r.status).toBe(422);
      expect(r.body.codigo).toBe('SALDO_CERO');
      expect(await estadoEnBd(s.id)).toBe('BORRADOR');

      const nueva = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '10.00',
      });
      expect(nueva.body.codigo).toBe('SALDO_CERO');
    });

    it('sin presupuesto → no puede enviarse y dice qué falta (RN-07)', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const { body: s } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const r = await ana.post(`/solicitudes/${s.id}/enviar`);
      expect(r.status).toBe(422);
      expect(r.body).toMatchObject({
        codigo: 'SOPORTES_INCOMPLETOS',
        detalles: { faltantes: ['PRESUPUESTO'] },
      });
      expect(await estadoEnBd(s.id)).toBe('BORRADOR');
    });

    it('causal fuera del Art. 144 → Rechazada por el sistema, con motivo y aviso', async () => {
      const r = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, grande.id)),
        grande.tipoId,
        '100.00',
        'VACACIONES',
      );
      expect(r.body.estado).toBe('RECHAZADA');
      expect(r.body.motivoRechazo).toMatch(/no está permitida/);
      expect(eventos()).toContain(`solicitud_rechazada:${r.body.id}`);
    });

    it('dos envíos simultáneos no comprometen el mismo disponible', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const ids: string[] = [];
      for (let i = 0; i < 2; i++) {
        const { body } = await ana.post('/solicitudes', {
          tipoId: grande.tipoId,
          causal: 'SALUD',
          montoSolicitado: '500.00',
        });
        await ana.subir(`/solicitudes/${body.id}/soportes`, 'PRESUPUESTO', ARCHIVOS.pdf);
        ids.push(body.id);
      }
      const [a, b] = await Promise.all(ids.map((id) => ana.post(`/solicitudes/${id}/enviar`)));
      const aprobables = [a.body.montoAprobable, b.body.montoAprobable].sort();
      expect(aprobables).toEqual(['250.00', '500.00']);
    });

    it('no se envía dos veces', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const r = await solicitudEnviada(ana, grande.tipoId, '100.00');
      const otra = await ana.post(`/solicitudes/${r.body.id}/enviar`);
      expect(otra.status).toBe(409);
      expect(otra.body.codigo).toBe('TRANSICION_INVALIDA');
    });
  });

  // ---------------------------------------------------------------------------
  describe('cancelación (RF-SOL-05)', () => {
    it('en borrador se cancela sin aviso; en revisión avisa a RRHH y libera el saldo', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const ana = ctx.como(usuario);
      const { body: borrador } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      expect((await ana.post(`/solicitudes/${borrador.id}/cancelar`)).body.estado).toBe(
        'CANCELADA',
      );
      expect(eventos()).not.toContain(`solicitud_cancelada:${borrador.id}`);

      const enRevision = await solicitudEnviada(ana, grande.tipoId, '700.00');
      const r = await ana.post(`/solicitudes/${enRevision.body.id}/cancelar`);
      expect(r.body.estado).toBe('CANCELADA');
      expect(eventos()).toContain(`solicitud_cancelada:${enRevision.body.id}`);
      expect(ctx.empleados.recalculos).toContain(usuario.empleadoId);

      // El saldo comprometido se liberó: puede volver a pedir hasta 750,00.
      expect((await solicitudEnviada(ana, grande.tipoId, '750.00')).body.montoAprobable).toBe(
        '750.00',
      );
      expect((await ana.post(`/solicitudes/${r.body.id}/cancelar`)).status).toBe(409);
    });

    it('la auditoría va en la misma transacción: si falla, el cambio se revierte (RF-EMR-06)', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const { body: borrador } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '100.00',
      });
      const espia = jest
        .spyOn(ctx.deps.empresas, 'registrarAuditoria')
        .mockRejectedValueOnce(new Error('auditoría no disponible'));
      try {
        const r = await ana.post(`/solicitudes/${borrador.id}/cancelar`);
        expect(r.status).toBe(500);
        // Se escribió con el cliente de la transacción, no con el pool.
        expect(espia.mock.calls[0][1]).toBeDefined();
      } finally {
        espia.mockRestore();
      }
      expect(await estadoEnBd(borrador.id)).toBe('BORRADOR');
      expect(eventos()).not.toContain(`solicitud_cancelada:${borrador.id}`);

      // Sin el fallo, el cambio y su registro quedan juntos.
      expect((await ana.post(`/solicitudes/${borrador.id}/cancelar`)).body.estado).toBe(
        'CANCELADA',
      );
      expect((await auditoria(borrador.id)).map((a) => a.detalle.accion)).toEqual(['CANCELAR']);
    });
  });

  // ---------------------------------------------------------------------------
  describe('UC-01.3 decisión de RRHH', () => {
    it('aprobar emite la instrucción de pago y pasa a Pago Instruido (empresa grande)', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const s = await solicitudEnviada(ana, grande.tipoId, '900.00');
      const bandeja = await ctx
        .como(grande.rrhh)
        .get('/solicitudes?estado=EN_REVISION&tamanoPagina=100');
      expect(bandeja.body.datos.map((x: { id: string }) => x.id)).toContain(s.body.id);
      expect(bandeja.body.datos[0].empleado).toMatchObject({ nombre: 'Ana Pérez' });

      const r = await ctx.como(grande.rrhh).patch(`/solicitudes/${s.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'FIDEICOMISO',
      });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({
        estado: 'PAGO_INSTRUIDO',
        instruccionPago: { monto: '750.00', canal: 'FIDEICOMISO', referenciaPago: null },
      });
      expect(eventos()).toContain(`solicitud_aprobada:${s.body.id}`);
      const cambios = (await auditoria(s.body.id)).map((a) => a.detalle.accion);
      expect(cambios).toEqual(['ENVIAR', 'VALIDACION_CORRECTA', 'APROBAR', 'EMITIR_INSTRUCCION']);
    });

    it('aprobar en una pyme también publica el evento (CU-04 decide a Administración y Gerencia)', async () => {
      const s = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, pyme.id)),
        pyme.tipoId,
        '100.00',
      );
      await ctx.como(pyme.rrhh).patch(`/solicitudes/${s.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'CONTABILIDAD',
      });
      const evento = ctx.notificaciones.recibidos.find(
        (e) => e.solicitudId === s.body.id && e.evento === 'solicitud_aprobada',
      );
      expect(evento).toMatchObject({ empresaId: pyme.id });
    });

    it('rechazar exige motivo (RN-08) y avisa al empleado', async () => {
      const s = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, grande.id)),
        grande.tipoId,
        '100.00',
      );
      const rrhh = ctx.como(grande.rrhh);
      expect(
        (await rrhh.patch(`/solicitudes/${s.body.id}/decision`, { decision: 'RECHAZAR' })).status,
      ).toBe(400);
      const r = await rrhh.patch(`/solicitudes/${s.body.id}/decision`, {
        decision: 'RECHAZAR',
        motivo: 'El presupuesto está ilegible.',
      });
      expect(r.body).toMatchObject({
        estado: 'RECHAZADA',
        motivoRechazo: 'El presupuesto está ilegible.',
      });
      const evento = ctx.notificaciones.recibidos.find(
        (e) => e.solicitudId === s.body.id && e.evento === 'solicitud_rechazada',
      );
      expect(evento).toMatchObject({ motivo: 'El presupuesto está ilegible.' });
    });

    it('solo RRHH decide, solo sobre solicitudes en revisión y de su empresa', async () => {
      const ana = ctx.como(await nuevoEmpleado(pool, grande.id));
      const s = await solicitudEnviada(ana, grande.tipoId, '100.00');
      const aprobar = { decision: 'APROBAR', canalPago: 'CONTABILIDAD' };
      expect(
        (await ctx.como(grande.tesoreria).patch(`/solicitudes/${s.body.id}/decision`, aprobar))
          .status,
      ).toBe(403);
      expect(
        (await ctx.como(pyme.rrhh).patch(`/solicitudes/${s.body.id}/decision`, aprobar)).status,
      ).toBe(404);
      expect(
        (
          await ctx
            .como(grande.rrhh)
            .patch(`/solicitudes/${s.body.id}/decision`, { decision: 'APROBAR' })
        ).status,
      ).toBe(400);

      const { body: borrador } = await ana.post('/solicitudes', {
        tipoId: grande.tipoId,
        causal: 'SALUD',
        montoSolicitado: '10.00',
      });
      const r = await ctx.como(grande.rrhh).patch(`/solicitudes/${borrador.id}/decision`, aprobar);
      expect(r.status).toBe(409);
    });

    it('RNF-08: no aprueba por encima de lo disponible al momento de aprobar', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const s = await solicitudEnviada(ctx.como(usuario), grande.tipoId, '700.00');
      ctx.empleados.topes.set(usuario.empleadoId!, '500.00'); // p. ej., se corrigió el salario
      const r = await ctx.como(grande.rrhh).patch(`/solicitudes/${s.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'CONTABILIDAD',
      });
      expect(r.status).toBe(422);
      expect(r.body.codigo).toBe('SALDO_INSUFICIENTE');
      expect(await estadoEnBd(s.body.id)).toBe('EN_REVISION');
    });
  });

  // ---------------------------------------------------------------------------
  describe('UC-01.4 confirmación de pago', () => {
    // Deja una solicitud de 300.00 aprobada por RRHH (en PAGO_INSTRUIDO), lista para confirmar el pago.
    async function aprobada() {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const s = await solicitudEnviada(ctx.como(usuario), grande.tipoId, '300.00');
      await ctx.como(grande.rrhh).patch(`/solicitudes/${s.body.id}/decision`, {
        decision: 'APROBAR',
        canalPago: 'CONTABILIDAD',
      });
      return { id: s.body.id as string, usuario };
    }

    it('Tesorería registra referencia y fecha → Pagada, aviso y recálculo del saldo', async () => {
      const { id, usuario } = await aprobada();
      const tesoreria = ctx.como(grande.tesoreria);
      const pendientes = await tesoreria.get('/solicitudes?estado=PAGO_INSTRUIDO&tamanoPagina=100');
      expect(pendientes.body.datos.map((x: { id: string }) => x.id)).toContain(id);

      const r = await tesoreria.post(`/solicitudes/${id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'REF-0012345678',
      });
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('PAGADA');
      expect(r.body.instruccionPago).toMatchObject({ referenciaPago: 'REF-0012345678' });
      expect(r.body.instruccionPago.fechaConfirmacion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(eventos()).toContain(`pago_confirmado:${id}`);
      expect(ctx.empleados.recalculos).toContain(usuario.empleadoId);

      const repetido = await tesoreria.post(`/solicitudes/${id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'OTRA',
      });
      expect(repetido.status).toBe(409);

      // El contrato de CU-01 que usa CU-03 ya cuenta lo pagado.
      const montos = await new ServicioSolicitudesPg(pool).montosPorEmpleado(
        grande.id,
        usuario.empleadoId!,
        grande.tipoId,
      );
      expect(montos).toEqual({ pagado: '300.00', comprometido: '0.00' });
    });

    it('si el pago no se pudo ejecutar, registra la incidencia y sigue en Pago Instruido', async () => {
      const { id } = await aprobada();
      const r = await ctx.como(grande.tesoreria).post(`/solicitudes/${id}/confirmacion-pago`, {
        resultado: 'INCIDENCIA',
        incidencia: 'El banco rechazó la transferencia.',
      });
      expect(r.body).toMatchObject({
        estado: 'PAGO_INSTRUIDO',
        instruccionPago: { incidencia: 'El banco rechazó la transferencia.' },
      });
      expect((await auditoria(id)).map((a) => a.accion)).toContain('INCIDENCIA_PAGO');
    });

    it('valida la fecha de pago y que solo Tesorería confirme', async () => {
      const { id } = await aprobada();
      const futura = await ctx.como(grande.tesoreria).post(`/solicitudes/${id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'R',
        fechaPago: '2999-01-01',
      });
      expect(futura.body.codigo).toBe('FECHA_PAGO');
      const rrhh = await ctx.como(grande.rrhh).post(`/solicitudes/${id}/confirmacion-pago`, {
        resultado: 'PAGADO',
        referenciaPago: 'R',
      });
      expect(rrhh.status).toBe(403);
    });
  });

  // ---------------------------------------------------------------------------
  describe('contrato de CU-01 para CU-03 y CU-04 (ServicioSolicitudesPg)', () => {
    it('obtiene una solicitud solo dentro de su empresa y tolera ids inválidos', async () => {
      const s = await solicitudEnviada(
        ctx.como(await nuevoEmpleado(pool, grande.id)),
        grande.tipoId,
        '100.00',
      );
      const contrato = new ServicioSolicitudesPg(pool);
      expect(await contrato.obtenerSolicitud(grande.id, s.body.id)).toMatchObject({
        id: s.body.id,
        estado: 'EN_REVISION',
        montoAprobable: '100.00',
      });
      expect(await contrato.obtenerSolicitud(pyme.id, s.body.id)).toBeNull();
      expect(await contrato.obtenerSolicitud(grande.id, 'no-es-uuid')).toBeNull();
      expect(await contrato.montosPorEmpleado(grande.id, 'x', grande.tipoId)).toEqual({
        pagado: '0.00',
        comprometido: '0.00',
      });
    });
  });

  it('resumen por estado y tipo para el dashboard de CU-04 (RF-REP-01)', async () => {
    const empresa = await prepararEmpresa(pool, 'PYME');
    // `ctx.como(usuario)` devuelve un cliente HTTP que actúa con la sesión de ese usuario.
    const ana = ctx.como(await nuevoEmpleado(pool, empresa.id));
    const beto = ctx.como(await nuevoEmpleado(pool, empresa.id));
    await solicitudEnviada(ana, empresa.tipoId, '100.10'); // EN_REVISION por 100,10
    await solicitudEnviada(beto, empresa.tipoId, '900.00'); // EN_REVISION ajustada a 750,00
    await ana.post('/solicitudes', {
      tipoId: empresa.tipoId,
      causal: 'SALUD',
      montoSolicitado: '50.00',
    }); // BORRADOR

    const contrato = new ServicioSolicitudesPg(pool);
    const resumen = await contrato.resumenPorEstadoYTipo(empresa.id);
    expect(resumen.porEstado).toEqual(
      expect.arrayContaining([
        { estado: 'EN_REVISION', cantidad: 2, monto: '850.10' },
        { estado: 'BORRADOR', cantidad: 1, monto: '50.00' },
      ]),
    );
    expect(resumen.porEstado).toHaveLength(2);
    expect(resumen.porTipo).toEqual([{ tipoId: empresa.tipoId, cantidad: 3, monto: '900.10' }]);

    // Solo cuenta las solicitudes de esa empresa (RN-13).
    const vacia = await prepararEmpresa(pool, 'GRANDE');
    expect(await contrato.resumenPorEstadoYTipo(vacia.id)).toEqual({ porEstado: [], porTipo: [] });
    expect(await contrato.resumenPorEstadoYTipo('no-es-uuid')).toEqual({
      porEstado: [],
      porTipo: [],
    });
  });

  // ---------------------------------------------------------------------------
  describe('consulta, historial y aislamiento (RF-SOL-09, RN-13)', () => {
    it('el empleado ve solo las suyas; RRHH, Tesorería y Finanzas las de su empresa', async () => {
      const usuarioAna = await nuevoEmpleado(pool, grande.id);
      const ana = ctx.como(usuarioAna);
      const beto = ctx.como(await nuevoEmpleado(pool, grande.id));
      const s = await solicitudEnviada(ana, grande.tipoId, '100.00');

      const propias = await ana.get('/solicitudes');
      expect(
        propias.body.datos.every(
          (x: { empleadoId: string }) => x.empleadoId === usuarioAna.empleadoId,
        ),
      ).toBe(true);
      expect(propias.body.datos[0]).not.toHaveProperty('empleado');
      expect((await ana.get(`/solicitudes/${s.body.id}`)).status).toBe(200);
      expect((await beto.get(`/solicitudes/${s.body.id}`)).status).toBe(404);

      for (const u of [grande.rrhh, grande.tesoreria, grande.finanzas]) {
        expect((await ctx.como(u).get(`/solicitudes/${s.body.id}`)).status).toBe(200);
      }
      expect((await ctx.como(pyme.rrhh).get(`/solicitudes/${s.body.id}`)).status).toBe(404);
      const deOtra = await ctx.como(pyme.rrhh).get('/solicitudes?tamanoPagina=100');
      expect(deOtra.body.datos.every((x: { empresaId: string }) => x.empresaId === pyme.id)).toBe(
        true,
      );

      const plataforma = await insertarUsuario(pool, 'ADMIN_PLATAFORMA', null);
      expect((await ctx.como(plataforma).get('/solicitudes')).status).toBe(403);
    });

    it('filtra por estado, empleado y fechas, y pagina', async () => {
      const usuario = await nuevoEmpleado(pool, grande.id);
      const ana = ctx.como(usuario);
      await solicitudEnviada(ana, grande.tipoId, '10.00');
      await solicitudEnviada(ana, grande.tipoId, '20.00');
      const rrhh = ctx.como(grande.rrhh);
      const hoy = hoyEnCaracas();
      const r = await rrhh.get(
        `/solicitudes?empleadoId=${usuario.empleadoId}&estado=EN_REVISION&desde=${hoy}&hasta=${hoy}&tamanoPagina=1`,
      );
      expect(r.body).toMatchObject({ total: 2, tamanoPagina: 1 });
      expect(r.body.datos).toHaveLength(1);
      expect((await rrhh.get('/solicitudes?estado=INVENTADO')).status).toBe(400);
      expect((await rrhh.get('/solicitudes/no-es-un-id')).status).toBe(404);
    });
  });
});
