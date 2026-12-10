/**
 * Capa de rutas HTTP de CU-01: valida la entrada con zod, exige el rol y delega todo en
 * ServicioGestionSolicitudes. No contiene reglas de negocio. Se monta bajo /api/solicitudes y
 * requiere un usuario ya autenticado (el middleware de autenticación llena `req.usuario`).
 *
 * Diagramas: componentes (33), solicitudes/rutas (src > modules > solicitudes); clases (21), caja
 *   «control» RouterSolicitudes.
 */

import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { CANALES_PAGO, ESTADOS_SOLICITUD, SOPORTE_MAX_BYTES, TIPOS_SOPORTE } from '@alfa/shared';
import { ErrorHttp } from '../../../shared/http/errores';
import { idDeRuta } from '../../../shared/http/ids';
import { leerPaginacion } from '../../../shared/http/paginacion';
import { requerirRol } from '../../../shared/middleware/autenticacion';
import { esMontoValido } from '../dominio/montos';
import { hoyEnCaracas } from '../../../shared/fechas/zona-caracas';
import type { ContextoSolicitudes } from '../contexto';
import { ServicioGestionSolicitudes } from '../servicios/servicio-gestion-solicitudes';

// Esquemas de validación de la entrada. Si un dato no cumple, zod lanza un error que el manejador
// de errores global convierte en una respuesta 400.
const esquemaUuid = z.uuid('Id inválido');
/**
 * Valida que una fecha llegue como texto con formato AAAA-MM-DD; se usa en los filtros desde y
 * hasta y en la fecha de pago.
 */
const esquemaFecha = z.iso.date('Fecha con formato AAAA-MM-DD');
/** Monto como texto con hasta dos decimales y mayor que cero; nunca se recibe como número flotante. */
const esquemaMonto = z
  .string()
  .trim()
  .refine(esMontoValido, 'Monto con hasta dos decimales, por ejemplo "1500.00"')
  .refine((m) => Number(m) > 0, 'El monto debe ser mayor que cero');
/** Causal elegida por el empleado (por ejemplo vivienda o salud); el servicio verifica si el tipo la permite. */
const esquemaCausal = z.string().trim().min(1, 'Indica la causal').max(50);

/** Datos para crear una solicitud en BORRADOR. */
const esquemaBorrador = z.object({
  tipoId: esquemaUuid,
  causal: esquemaCausal,
  montoSolicitado: esquemaMonto,
});

/** Edición de un borrador: causal y/o monto, al menos uno; `.strict()` rechaza campos desconocidos. */
const esquemaEdicion = z
  .object({ causal: esquemaCausal, montoSolicitado: esquemaMonto })
  .partial()
  .strict()
  .refine((c) => Object.keys(c).length > 0, 'No hay cambios');

/** Filtros opcionales del listado; `desde` y `hasta` son días de Caracas. */
const esquemaFiltros = z.object({
  estado: z.enum(ESTADOS_SOLICITUD).optional(),
  tipoId: esquemaUuid.optional(),
  empleadoId: esquemaUuid.optional(),
  desde: esquemaFecha.optional(),
  hasta: esquemaFecha.optional(),
});

/** Decisión de RRHH: aprobar (con el canal de pago) o rechazar (con motivo obligatorio). */
const esquemaDecision = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APROBAR'), canalPago: z.enum(CANALES_PAGO) }),
  z.object({
    decision: z.literal('RECHAZAR'),
    // RN-08: todo rechazo requiere un motivo.
    motivo: z.string().trim().min(5, 'Explica el motivo del rechazo').max(1000),
  }),
]);

/** Resultado que registra Tesorería: pago realizado (con referencia) o incidencia. */
const esquemaConfirmacion = z.discriminatedUnion('resultado', [
  z.object({
    resultado: z.literal('PAGADO'),
    referenciaPago: z.string().trim().min(1, 'Indica la referencia del pago').max(100),
    fechaPago: esquemaFecha.default(() => hoyEnCaracas()),
  }),
  z.object({
    resultado: z.literal('INCIDENCIA'),
    incidencia: z.string().trim().min(5, 'Describe la incidencia').max(1000),
  }),
]);

/** Tipo de soporte que declara el empleado al subir el archivo. */
const esquemaTipoSoporte = z.object({ tipo: z.enum(TIPOS_SOPORTE) });

/** Un solo archivo en memoria, de hasta 10 MB (RF-SOL-03). */
const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: SOPORTE_MAX_BYTES, files: 1, fields: 5 },
}).single('archivo');

/**
 * Ejecuta multer y traduce sus errores a errores HTTP (413 si el archivo es demasiado grande).
 *
 * Secuencia: [SOL-03.10] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes), paso
 *   10 de 24.
 *   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-03.09 backend/src/shared/http/ids.ts:29 (esUuid)
 *   Después: SOL-03.11 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:803 (adjuntarSoporte)
 * Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
 *   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
 */
const recibirArchivo: RequestHandler = (req, res, next) => {
  subida(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(
        err.code === 'LIMIT_FILE_SIZE'
          ? new ErrorHttp(413, 'ARCHIVO_GRANDE', 'El archivo supera 10 MB')
          : new ErrorHttp(400, 'ARCHIVO_INVALIDO', err.message),
      );
      return;
    }
    next(err as Error | undefined);
  });
};

/**
 * Content-Disposition con el nombre original, a salvo de caracteres especiales (RFC 6266).
 *
 * Secuencia: [SOL-08.17] recorrido «Descargar un soporte» (GET
 *   /api/solicitudes/:id/soportes/:soporteId), paso 17 de 17.
 *   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
 *   Antes:   SOL-08.16 backend/src/modules/empresas/datos/auditoria.ts:26 (registrarAuditoria)
 *   Después: la respuesta vuelve a SOL-08.01 frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:472 (descargar)
 *   También es [SOL-10.31] «Descargar la constancia del pago»; [SOL-14.26] «Exportar la consulta a
 *     Excel».
 * Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
 *   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
 */
const disposicion = (nombre: string) =>
  `attachment; filename="${nombre.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;

/**
 * CU-01 Gestión de solicitudes de anticipo. Responsable: Mario Sánchez.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
 * Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
 *   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
 */
export function crearRutasSolicitudes(ctx: ContextoSolicitudes): Router {
  // Un rol por tipo de operación; el servicio vuelve a comprobar la empresa y, para el empleado,
  // que la solicitud sea suya.
  const r = Router();
  const servicio = new ServicioGestionSolicitudes(ctx);
  const empleado = requerirRol('EMPLEADO');
  const rrhh = requerirRol('ADMIN_RRHH');
  const tesoreria = requerirRol('TESORERIA');
  const duenoORrhh = requerirRol('EMPLEADO', 'ADMIN_RRHH');
  // El administrador de la plataforma no ve solicitudes: son datos de cada empresa.
  const deLaEmpresa = requerirRol('EMPLEADO', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS');

  // Listado paginado y filtrable de la empresa (el empleado solo ve las suyas).
  // [HU 2 SPRINT 2 - PASO 3 RUTA BACKEND] Viene de `frontend/src/modules/solicitudes/api.ts` (`listarSolicitudes`).
  // Valida rol (`deLaEmpresa`) y filtros con Zod (`esquemaFiltros`) -> SALTA A: `servicios/servicio-gestion-solicitudes.ts` -> `servicio.listar(...)`.
  // Secuencia: [SOL-11.05] recorrido «Listar las solicitudes» (GET /api/solicitudes), paso 5 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-11.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-11.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/', deLaEmpresa, async (req, res) => {
    const filtros = esquemaFiltros.parse(req.query);
    res.json(await servicio.listar(req.usuario!, filtros, leerPaginacion(req.query)));
  });

  // Crea un borrador.
  // Secuencia: [SOL-01.05] recorrido «Guardar el borrador» (POST /api/solicitudes), paso 5 de 31.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 04,
  //     mensaje 16; 05, mensaje 6.
  //   Antes:   SOL-01.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-01.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.post('/', empleado, async (req, res) => {
    res.status(201).json(await servicio.crear(req.usuario!, esquemaBorrador.parse(req.body)));
  });

  // Historia «Consultar solicitudes» (Brief v1.1): totales por estado y tipo con los filtros de
  // la lista. Va antes de /:id para que «totales» no se tome como un id.
  // [HU 2 SPRINT 2 - PASO 3 RUTA BACKEND (TOTALES Y TIEMPOS)] Viene de `obtenerTotales` (`solicitudes/api.ts`).
  // Exige rol RRHH/Tesorería/Finanzas y valida filtros -> SALTA A: `servicios/servicio-gestion-solicitudes.ts` -> `servicio.totales(...)`.
  // Secuencia: [SOL-13.05] recorrido «Ver los totales con filtros» (GET /api/solicitudes/totales),
  //   paso 5 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-13.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-13.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/totales', requerirRol('ADMIN_RRHH', 'TESORERIA', 'FINANZAS'), async (req, res) => {
    res.json(await servicio.totales(req.usuario!, esquemaFiltros.parse(req.query)));
  });

  // Exportación a CSV (Excel) de la lista con los mismos filtros; queda en la auditoría.
  // [HU 2 SPRINT 2 - PASO 3 RUTA BACKEND (EXPORTAR EXCEL)] Viene de `exportarSolicitudes` (`solicitudes/api.ts`).
  // Exige rol RRHH/Tesorería/Finanzas -> SALTA A: `servicios/servicio-gestion-solicitudes.ts` -> `servicio.exportar(...)`.
  // Secuencia: [SOL-14.05] recorrido «Exportar la consulta a Excel» (GET
  //   /api/solicitudes/exportar), paso 5 de 26.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-14.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-14.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/exportar', requerirRol('ADMIN_RRHH', 'TESORERIA', 'FINANZAS'), async (req, res) => {
    const archivo = await servicio.exportar(req.usuario!, esquemaFiltros.parse(req.query));
    res
      .status(200)
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': disposicion(archivo.nombre),
        'Cache-Control': 'private, no-store',
        'X-Filas': String(archivo.filas),
      })
      .send(archivo.contenido);
  });

  // Detalle con soportes e instrucción de pago.
  // Secuencia: [SOL-12.05] recorrido «Ver el detalle de la solicitud» (GET /api/solicitudes/:id),
  //   paso 5 de 18.
  //   Historia Consultar solicitudes (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-12.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-12.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/:id', deLaEmpresa, async (req, res) => {
    res.json(await servicio.obtener(req.usuario!, idDeRuta(req)));
  });

  // Edita un borrador.
  // Secuencia: [SOL-02.05] recorrido «Cambiar el monto del borrador» (PATCH /api/solicitudes/:id),
  //   paso 5 de 25.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-02.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-02.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.patch('/:id', empleado, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.editar(req.usuario!, id, esquemaEdicion.parse(req.body)));
  });

  // El id se valida antes de que multer lea el archivo (hasta 10 MB en memoria).
  // Secuencia: [SOL-03.07] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
  //   paso 7 de 24.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  //   Después: SOL-03.08 backend/src/shared/http/ids.ts:48 (idDeRuta)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  const idValido: RequestHandler = (req, _res, next) => {
    idDeRuta(req);
    next();
  };

  // Adjunta un soporte (PDF, JPG o PNG) a un borrador.
  // Secuencia: [SOL-03.05] recorrido «Adjuntar un soporte» (POST /api/solicitudes/:id/soportes),
  //   paso 5 de 24.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
  //     mensaje 6.
  //   Antes:   SOL-03.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-03.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.post('/:id/soportes', empleado, idValido, recibirArchivo, async (req, res) => {
    const id = idDeRuta(req);
    const { tipo } = esquemaTipoSoporte.parse(req.body);
    if (!req.file) throw new ErrorHttp(400, 'ARCHIVO_REQUERIDO', 'Adjunta un archivo');
    const soporte = await servicio.adjuntarSoporte(req.usuario!, id, tipo, {
      // multer entrega el nombre decodificado como latin1; los navegadores lo envían en UTF-8.
      nombre: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
      contenido: req.file.buffer,
    });
    res.status(201).json(soporte);
  });

  // Descarga el soporte descifrado; solo el dueño o RRHH, y sin caché en el navegador.
  // Secuencia: [SOL-08.04] recorrido «Descargar un soporte» (GET
  //   /api/solicitudes/:id/soportes/:soporteId), paso 4 de 17.
  //   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-08.03 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-08.05 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/:id/soportes/:soporteId', duenoORrhh, async (req, res) => {
    const archivo = await servicio.descargarSoporte(
      req.usuario!,
      idDeRuta(req),
      idDeRuta(req, 'soporteId'),
    );
    res
      .status(200)
      .set({
        'Content-Type': archivo.mime,
        'Content-Disposition': disposicion(archivo.nombre),
        'Cache-Control': 'private, no-store',
      })
      .send(archivo.contenido);
  });

  // Constancia del anticipo pagado: dueño, RRHH, Tesorería y Finanzas de la empresa.
  // [HU 1 SPRINT 2 - PASO 3 RUTA BACKEND (CONSTANCIA PDF)] Viene de `descargarConstancia` (`solicitudes/api.ts`).
  // Valida rol `deLaEmpresa` y UUID -> SALTA A: `servicios/servicio-gestion-solicitudes.ts` -> `servicio.constancia(...)`.
  // Secuencia: [SOL-10.05] recorrido «Descargar la constancia del pago» (GET
  //   /api/solicitudes/:id/constancia), paso 5 de 31.
  //   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-10.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-10.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)» (es del segundo Sprint: la caja publicada es anterior y no lo lista);
  //   componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.get('/:id/constancia', deLaEmpresa, async (req, res) => {
    const archivo = await servicio.constancia(req.usuario!, idDeRuta(req));
    res
      .status(200)
      .set({
        'Content-Type': archivo.mime,
        'Content-Disposition': disposicion(archivo.nombre),
        'Cache-Control': 'private, no-store',
      })
      .send(archivo.contenido);
  });

  // Quita un soporte de un borrador.
  // Secuencia: [SOL-04.05] recorrido «Quitar un soporte» (DELETE
  //   /api/solicitudes/:id/soportes/:soporteId), paso 5 de 15.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-04.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-04.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.delete('/:id/soportes/:soporteId', empleado, async (req, res) => {
    await servicio.eliminarSoporte(req.usuario!, idDeRuta(req), idDeRuta(req, 'soporteId'));
    res.status(204).end();
  });

  // Envía la solicitud: el sistema la valida y la deja EN_REVISION (o RECHAZADA por causal).
  // Secuencia: [SOL-05.05] recorrido «Enviar la solicitud» (POST /api/solicitudes/:id/enviar), paso
  //   5 de 69.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
  //     mensaje 26.
  //   Antes:   SOL-05.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-05.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.post('/:id/enviar', empleado, async (req, res) => {
    res.json(await servicio.enviar(req.usuario!, idDeRuta(req)));
  });

  // El empleado cancela su solicitud (en BORRADOR o EN_REVISION).
  // Secuencia: [SOL-06.05] recorrido «Descartar o cancelar la solicitud» (POST
  //   /api/solicitudes/:id/cancelar), paso 5 de 40.
  //   Historia Crear solicitud (Gestión de solicitudes, primer Sprint). Diagrama de secuencia 05,
  //     mensaje 72.
  //   Antes:   SOL-06.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-06.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.post('/:id/cancelar', empleado, async (req, res) => {
    res.json(await servicio.cancelar(req.usuario!, idDeRuta(req)));
  });

  // RRHH aprueba o rechaza una solicitud EN_REVISION.
  // Secuencia: [SOL-07.05] recorrido «Aprobar o rechazar la solicitud» (PATCH
  //   /api/solicitudes/:id/decision), paso 5 de 48.
  //   Historia Aprobar solicitud (Gestión de solicitudes, primer Sprint).
  //   Antes:   SOL-07.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-07.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.patch('/:id/decision', rrhh, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.decidir(req.usuario!, id, esquemaDecision.parse(req.body)));
  });

  // Tesorería confirma el pago (PAGADA) o registra una incidencia.
  // [HU 1 SPRINT 2: PAGAR SOLICITUD - PASO 3 RUTA BACKEND] Viene de `confirmarPago` (`solicitudes/api.ts`).
  // Exige rol `TESORERIA` y valida body con Zod (`esquemaConfirmacion`) -> SALTA A: `servicios/servicio-gestion-solicitudes.ts` -> `servicio.confirmarPago(...)`.
  // Secuencia: [SOL-09.05] recorrido «Confirmar el pago» (POST
  //   /api/solicitudes/:id/confirmacion-pago), paso 5 de 41.
  //   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
  //   Antes:   SOL-09.04 backend/src/shared/middleware/autenticacion.ts:77 (autenticar)
  //   Después: SOL-09.06 backend/src/shared/middleware/autenticacion.ts:139 (requerirRol)
  // Diagramas: clases (21), caja «control» RouterSolicitudes, fila «Controladores», columna
  //   «Solicitudes (CU-01)»; componentes (33), solicitudes/rutas (src > modules > solicitudes).
  r.post('/:id/confirmacion-pago', tesoreria, async (req, res) => {
    const id = idDeRuta(req);
    res.json(await servicio.confirmarPago(req.usuario!, id, esquemaConfirmacion.parse(req.body)));
  });

  return r;
}
