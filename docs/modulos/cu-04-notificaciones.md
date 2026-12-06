# CU-04 Gestión de notificaciones + reportes

**Responsable:** José Berroterán · **Revisión cruzada:** CU-02 Empresas (Marcel Garavito)
**Estado:** MVP implementado (historias #25, #26 y #27 del Sprint 1)

CU-04 avisa a cada actor cuando le toca actuar o debe estar informado: crea el aviso en su
bandeja de la aplicación, encola el correo y un proceso aparte lo envía. Además ofrece el
dashboard de solicitudes por estado y tipo a RRHH y Finanzas. El detalle de cada endpoint está
en [`docs/api/openapi.yaml`](../api/openapi.yaml).

## 1. Qué cubre

| Requerimiento | Qué hace                                                                        | Historia                                    |
| ------------- | ------------------------------------------------------------------------------- | ------------------------------------------- |
| RF-NOT-01     | Avisa a RRHH cuando una solicitud queda lista para revisión                     | #25 Bandeja de avisos y encolado de correos |
| RF-NOT-02     | Avisa la aprobación a Tesorería, a Finanzas y al empleado                       | #25                                         |
| RF-NOT-03     | Avisa el rechazo al empleado, con el motivo                                     | #25                                         |
| RF-NOT-04     | Avisa el pago confirmado al empleado y a Finanzas                               | #25                                         |
| RF-NOT-05     | Bandeja de avisos en la aplicación, con leídos y no leídos                      | #25                                         |
| RF-NOT-06     | Correos asíncronos: se encolan al crear el aviso y los envía el worker          | #25 (encolado) y #26 (worker, reintentos)   |
| RF-REP-01     | Dashboard de solicitudes por estado y tipo, con cantidades y montos por empresa | #27 Dashboard                               |

Además de los cuatro eventos de la tabla de requerimientos, CU-04 avisa a RRHH cuando el
empleado cancela una solicitud en revisión (`solicitud_cancelada`, agregado en el Sprint 0).

Queda para la **iteración 2 y posteriores**: las reglas de destinatarios que cada empresa pueda
configurar (RF-NOT-07), los reportes exportables (RF-REP-02) y los recordatorios (RF-NOT-08). Ver
la [sección 12](#12-queda-para-la-iteración-2-y-posteriores).

## 2. A quién se avisa en cada evento (UC-04.1, RN-10)

| Evento                  | Cuándo ocurre                                  | Empresa grande      | Pyme                     | Empleado          |
| ----------------------- | ---------------------------------------------- | ------------------- | ------------------------ | ----------------- |
| `solicitud_en_revision` | El envío pasa la validación automática         | RRHH                | RRHH                     | —                 |
| `solicitud_aprobada`    | RRHH aprueba y se emite la instrucción de pago | Tesorería, Finanzas | Administración, Gerencia | Sí                |
| `solicitud_rechazada`   | Rechaza el sistema o RRHH                      | —                   | —                        | Sí, con el motivo |
| `solicitud_cancelada`   | El empleado cancela una solicitud en revisión  | RRHH                | RRHH                     | —                 |
| `pago_confirmado`       | Tesorería o Administración confirma el pago    | Finanzas            | Gerencia                 | Sí                |

Ambos perfiles usan los mismos roles; en una pyme `TESORERIA` se muestra como **Administración** y
`FINANZAS` como **Gerencia**. Cómo se resuelve a quién avisar:

- **Mandan las reglas de la empresa.** CU-04 pide a CU-02 las reglas del evento
  (`regla_notificacion`): cada regla dice qué rol recibe el aviso y por qué canal (`APP`, `CORREO`
  o ambos). Las que carga CU-02 al registrar la empresa son las de la tabla, por ambos canales.
- **Sin reglas guardadas** para ese evento, valen los destinatarios por defecto del perfil de la
  empresa (`DESTINATARIOS_POR_DEFECTO` de `@alfa/shared`), por ambos canales.
- **Solo usuarios activos.** A una cuenta desactivada no se le avisa, aunque los demás
  destinatarios sí reciban el suyo. Un empleado sin cuenta de usuario tampoco rompe los avisos de
  los demás.
- **Sin repetidos.** Un usuario que cumple dos reglas (por ejemplo, Finanzas y además solicitante)
  recibe cada canal una sola vez; si es el solicitante, se le habla como solicitante.
- **El texto cambia según quién lo recibe.** El empleado lee "tu solicitud"; el personal lee el
  nombre del empleado. Los montos van con el formato de la empresa (`1.500,00 VES`), el rechazo
  incluye el motivo y el área que paga se llama como en el perfil (Tesorería o Administración). Si
  falta un dato (nombre, montos, motivo) se omite la frase: nunca se muestra "null" ni un valor vacío.

| Evento                  | Título para el personal                                                                                   | Título para el empleado       |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `solicitud_en_revision` | Nueva solicitud lista para revisión                                                                       | Tu solicitud está en revisión |
| `solicitud_aprobada`    | Solicitud aprobada: pago por ejecutar (Tesorería o Administración) · Solicitud aprobada (los demás roles) | Tu solicitud fue aprobada     |
| `solicitud_rechazada`   | Solicitud rechazada                                                                                       | Tu solicitud fue rechazada    |
| `solicitud_cancelada`   | Solicitud cancelada por el empleado                                                                       | Cancelaste tu solicitud       |
| `pago_confirmado`       | Pago confirmado                                                                                           | Recibiste tu anticipo         |

## 3. Modelo de filas (`notificacion`)

Por cada destinatario, canal, evento y solicitud hay **una fila**. Las dos del mismo aviso no se
mezclan: la de la bandeja es lo que ve la persona y la del correo es el seguimiento de su envío.

| Canal    | Qué representa                                                  | Estado inicial                 | Cómo cambia                                                                 |
| -------- | --------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| `APP`    | El aviso de la **bandeja** (lo que ve el usuario)               | `ENVIADO`, con `fecha_envio`   | Solo cambia `leida`, cuando el usuario lo marca                             |
| `CORREO` | El **seguimiento del envío** del correo (no sale en la bandeja) | `PENDIENTE`, sin `fecha_envio` | El worker lo pasa a `ENVIADO` o `FALLIDO`; `intentos` cuenta los reintentos |

| Estado      | Significa                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| `PENDIENTE` | El correo espera en la cola o en la espera de un reintento (o no hay cola configurada, como en las pruebas) |
| `ENVIADO`   | El servicio de correo aceptó el mensaje (`fecha_envio`). En la bandeja, el aviso ya está disponible         |
| `FALLIDO`   | Se agotaron los reintentos o no se pudo encolar. El aviso de la bandeja sigue visible                       |

- **Idempotente.** Si el mismo evento se publica dos veces, no se duplican avisos ni correos: solo se
  inserta una fila por usuario, solicitud, evento y canal.
- La tabla `notificacion` solo la escribe CU-04 (más el worker, que solo actualiza filas `CORREO`).

## 4. Del evento al aviso

```mermaid
sequenceDiagram
    participant C1 as CU-01 Solicitudes
    participant C4 as CU-04 Notificaciones
    participant C2 as CU-02 Empresas
    participant BD as PostgreSQL
    participant W as Worker (proceso aparte)
    participant S as Servicio de correo

    C1->>C1: Confirma el cambio de estado
    C1->>C4: Publica el evento en el bus
    C4->>C2: Empresa, reglas y usuarios destinatarios
    C4->>BD: Por destinatario: fila APP (ENVIADO) y fila CORREO (PENDIENTE)
    C4->>BD: Encola el correo en la cola "correos" (pg-boss)
    Note over C1,C4: Si algo falla aquí, solo se registra: la operación de CU-01 sigue
    W->>BD: Toma el correo de la cola
    W->>S: Lo envía
    W->>BD: ENVIADO, o reintento, o FALLIDO
```

1. CU-01 publica el evento **después de confirmar** su transacción. CU-04 se suscribe a los cinco
   eventos con `registrarSuscriptores(bus)`, que `crearDependencias()` llama al armar la aplicación.
2. CU-04 resuelve los destinatarios (sección 2) y crea primero el aviso de la bandeja, que es el
   respaldo si el correo falla, y después la fila del correo, que encola.
3. **El envío del correo nunca retrasa ni hace fallar a CU-01 (RNF-10).** En la petición solo se
   escribe en PostgreSQL y se encola; el SMTP lo habla el worker, en otro proceso. Cualquier error se
   registra y no llega a CU-01.
4. **Un fallo con un destinatario no aborta a los demás.** Cada aviso y cada encolado van por
   separado: si el correo de Tesorería no se puede encolar, Finanzas y el empleado reciben el suyo.
5. **Un fallo al encolar no deja la fila `PENDIENTE` para siempre.** Si no se puede encolar, la fila
   pasa a `FALLIDO` y el aviso de la bandeja se mantiene.
6. Si CU-01 o CU-03 no responden, el aviso sale **sin ese dato** (sin los montos o sin el nombre
   del empleado). Si la empresa no existe, no se avisa a nadie y queda constancia en el registro.

## 5. Correos asíncronos y reintentos (RF-NOT-06)

- **Cola.** El API deja el correo en la cola `correos` de pg-boss, que vive en la misma PostgreSQL
  (esquema `pgboss`). El trabajo trae `notificacionId`, `para`, `asunto`, `cuerpo` y `evento`; el
  asunto es el título del aviso y el cuerpo es el mismo texto. El API solo produce trabajos: reutiliza
  el pool de la aplicación y deja el mantenimiento de la cola al worker.
- **Worker.** `backend/src/worker.ts` es un proceso aparte (servicio `worker` de Docker Compose,
  `npm run dev:worker` o `npm run start:worker`). Toma los correos de uno en uno, para que si un
  envío falla solo se reintente ese correo y no los de otros destinatarios. Los envía por SMTP (en
  local llegan a Mailpit, en http://localhost:8025) y deja el resultado en la fila `CORREO`
  (`servicios/procesador-correos.ts`).
- **Reintentos.** "Hasta 3 reintentos" significa el **intento inicial más 3 reintentos**: cuatro
  intentos como máximo. La columna `intentos` guarda los **reintentos usados** (0 a 3, con un `CHECK`
  en la base que el worker nunca viola). Mientras el correo espera su siguiente reintento, `intentos`
  ya cuenta ese reintento.

| Qué pasa                                   | Fila `CORREO`                                | Qué hace el worker                              |
| ------------------------------------------ | -------------------------------------------- | ----------------------------------------------- |
| Sale en el intento inicial                 | `ENVIADO`, `intentos = 0`, con `fecha_envio` | Termina                                         |
| Falla el intento inicial                   | `PENDIENTE`, `intentos = 1`                  | Relanza el error: pg-boss programa el reintento |
| Falla el 1.er reintento                    | `PENDIENTE`, `intentos = 2`                  | Relanza el error                                |
| Falla el 2.º reintento                     | `PENDIENTE`, `intentos = 3`                  | Relanza el error                                |
| Falla el 3.er reintento (cuarto intento)   | `FALLIDO`, `intentos = 3`                    | No relanza: pg-boss no vuelve a intentarlo      |
| Sale en un reintento (por ejemplo, el 2.º) | `ENVIADO`, `intentos = 2`, con `fecha_envio` | Termina                                         |

- **Espera entre intentos.** La cola se crea con `retryDelay: 30` y `retryBackoff`: la espera crece.
  Con la fórmula de pg-boss son unos 30 a 60 segundos antes del primer reintento, 60 a 120 antes del
  segundo y 120 a 240 antes del tercero (incluye algo de azar). Las opciones de la cola son las mismas
  en el API y en el worker, porque pg-boss exige que coincidan.
- **Reentregas y errores de base de datos.** Si pg-boss entrega de nuevo un correo que ya estaba
  `ENVIADO` (por ejemplo, tras una caída del worker), no se vuelve a enviar. Si la fila no existe, el
  trabajo se descarta con una advertencia. Un error de base de datos no se trata como un fallo del
  SMTP: se propaga para que pg-boss reintente el trabajo.
- **Fallido no es perdido.** Un correo `FALLIDO` no afecta la bandeja: el aviso `APP` del mismo evento
  sigue ahí y el worker nunca lo toca.
- **El worker sobrevive** al corte de una conexión ociosa de su pool (reinicio de PostgreSQL, un
  proxy): lo registra y sigue procesando.

## 6. Bandeja de avisos (RF-NOT-05)

- Lista **solo los avisos del canal `APP` y únicamente los propios**: del más nuevo al más viejo
  (con `id` descendente si la fecha coincide) y paginados.
- La respuesta suma `noLeidas`, el total de avisos sin leer del usuario, que **no depende del filtro**
  `leida` de la lista.
- Marcar un aviso como leído es **idempotente**: repetirlo no cambia nada.
- Un aviso inexistente, un id mal formado o un aviso de correo (que no es de la bandeja) responden
  `404`. Un aviso que existe pero es de otra persona, de la misma o de otra empresa, responde `403`
  y no se modifica.
- El administrador de la plataforma no pertenece a ninguna empresa: no tiene bandeja y recibe una
  página vacía.

## 7. Dashboard de solicitudes por estado y tipo (RF-REP-01)

`GET /reportes/dashboard`, para el Administrador de RRHH y para Finanzas (Gerencia en una pyme).

```json
{
  "porEstado": [
    { "estado": "EN_REVISION", "cantidad": 2, "monto": "1500.00" },
    { "estado": "PAGADA", "cantidad": 1, "monto": "750.00" }
  ],
  "porTipo": [{ "codigo": "PRESTACIONES", "cantidad": 3, "monto": "2250.00" }]
}
```

- Es exactamente el esquema `Dashboard` del OpenAPI: sin `montoTotal`, sin números decimales. Los
  montos son **texto con dos decimales**, calculados por PostgreSQL con `NUMERIC` (RNF-08).
- **No tiene SQL propio.** Los datos salen de `deps.solicitudes.resumenPorEstadoYTipo(empresaId)`
  (CU-01) y cada `tipoId` se traduce a su código con `deps.empresas.obtenerTipoAnticipo` (CU-02).
- El `monto` de cada grupo es la suma del monto aprobable de sus solicitudes o, si todavía no tienen
  uno, del solicitado.
- `porEstado` va en el orden de `ESTADOS_SOLICITUD` y `porTipo` en el de `CODIGOS_TIPO_ANTICIPO`. Solo
  trae los grupos que tienen solicitudes; la pantalla completa con ceros los ocho estados.
- Un `tipoId` que ya no se encuentra se **omite con una advertencia** en el registro: no se inventa un
  código.
- **Si algo falla, responde el error** (`500`). No hay datos de ejemplo ni de contingencia.
- `GET /reportes/anticipos` (reportes exportables) sigue respondiendo `501`: es de la iteración 2.

## 8. Endpoints

| Endpoint                           | Quién                       | Qué hace                                                                         |
| ---------------------------------- | --------------------------- | -------------------------------------------------------------------------------- |
| `GET /notificaciones`              | Todos los roles con empresa | Bandeja del usuario, paginada (`pagina`, `tamanoPagina`) y con el filtro `leida` |
| `PATCH /notificaciones/{id}/leida` | El dueño del aviso          | Marca el aviso como leído; `403` si es de otra persona, `404` si no existe       |
| `GET /reportes/dashboard`          | `ADMIN_RRHH` y `FINANZAS`   | Cantidades y montos por estado y por tipo de la empresa del token                |
| `GET /reportes/anticipos`          | `ADMIN_RRHH` y `FINANZAS`   | Pendiente: responde `501` hasta la iteración 2                                   |

## 9. Aislamiento y seguridad

- **La empresa sale solo del token** (`empresaDelUsuario`). El dashboard no tiene ningún parámetro
  `empresaId`: si llega en la consulta o en el cuerpo, se ignora. Una prueba lo comprueba con dos
  empresas.
- **Cada usuario ve solo lo suyo.** La bandeja filtra por el usuario y la empresa del token, y marcar
  como leído un aviso ajeno es `403` (RN-13).
- **El administrador de la plataforma** no tiene bandeja ni dashboard: las solicitudes y los avisos son
  datos de cada empresa.
- **El dashboard solo lo ven RRHH y Finanzas.** El empleado, Tesorería y el administrador de la
  plataforma reciben `403`; sin token, `401`.
- A los usuarios desactivados no se les avisa, y el aviso de una empresa nunca llega a usuarios de otra.
- Todo el SQL es parametrizado. El correo lleva el mismo texto que el aviso de la bandeja, sin
  datos adicionales.

## 10. Cómo se integra con los demás módulos

`ServicioNotificacionesPg` (`backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts`) implementa el contrato
`ServicioNotificaciones` y está registrado en `dependencias.ts`; las rutas de la bandeja y del
dashboard las reciben desde `app.ts`. CU-04 **no ofrece métodos a CU-01**: se suscribe a sus eventos.

**CU-01 publica en el bus** (`shared/eventos/bus.ts`) los cinco eventos de la sección 2. Todos llevan
`empresaId`, `solicitudId`, `empleadoId` y `ocurridoEn`; el rechazo trae además el `motivo`. CU-01 no
decide a quién avisar: eso lo resuelve CU-04 con las reglas de cada empresa.

| Contrato que CU-04 consume                                        | De    | Para qué                                                           |
| ----------------------------------------------------------------- | ----- | ------------------------------------------------------------------ |
| `obtenerEmpresa`                                                  | CU-02 | Perfil (grande o pyme) y moneda de los textos                      |
| `listarReglas`                                                    | CU-02 | Qué rol recibe cada evento y por qué canal                         |
| `listarUsuariosPorRol` (solo activos), `obtenerUsuarioDeEmpleado` | CU-02 | Los usuarios destinatarios de cada rol y la cuenta del solicitante |
| `obtenerTipoAnticipo`                                             | CU-02 | Código de cada tipo en el dashboard                                |
| `obtenerSolicitud`                                                | CU-01 | Montos y motivo para el texto del aviso                            |
| `resumenPorEstadoYTipo`                                           | CU-01 | Los datos del dashboard                                            |
| `obtenerEmpleado`                                                 | CU-03 | El nombre del empleado en el texto del aviso                       |

CU-04 las llama siempre con el `empresaId` del evento o del token (RN-13). El nombre del empleado
lo entrega `obtenerEmpleado` de CU-03; si no se encuentra (por ejemplo, en una prueba que use el
mock de CU-03), el aviso dice "un empleado". Para
pruebas sin base de datos existe `ServicioNotificacionesMock`, que guarda los eventos recibidos.

## 11. Pantallas

| Ruta              | Quién                            | Qué hace                                                                                                                                                                                                   |
| ----------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/notificaciones` | Todos los roles con empresa      | **Mis avisos**: lista paginada, contador de sin leer, filtro Todos / Sin leer, enlace a la solicitud y botón para marcar como leída. RRHH y Finanzas ven además el enlace **Ver dashboard de solicitudes** |
| `/reportes`       | Administrador de RRHH y Finanzas | **Dashboard de solicitudes**: total de solicitudes y las tablas Por estado y Por tipo                                                                                                                      |

- **Por estado** muestra siempre los **ocho estados**, en el orden de `ESTADOS_SOLICITUD`; los que el
  servidor no trae van con 0 y `Bs. 0,00`. Los montos se muestran con `formatoMonto` y no se suman
  en el navegador: el total es solo de solicitudes.
- **Por tipo** usa un nombre legible por código: Prestaciones sociales, Reembolso por jornada
  extendida y Viáticos.
- Sin sesión, las dos rutas llevan al inicio de sesión; con un rol que no aplica, lo dicen. Tienen
  estados de carga y de error, y su contenido cabe desde 360 px de ancho.
- Llaman a la API con `api()` (que envía el token), nunca con `fetch` directo.

## 12. Queda para la iteración 2 y posteriores

| Pendiente                                                                     | Requerimiento | Entrega     | Estado hoy                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reglas de destinatarios configurables por empresa                             | RF-NOT-07     | Iteración 2 | CU-04 ya aplica las reglas guardadas, pero la empresa aún no puede cambiarlas: configurarlas es de CU-02 (RF-EMR-07) y ese endpoint responde `501` |
| Reportes por total, tipo, empleado, área y periodo, exportables a PDF y Excel | RF-REP-02     | Iteración 2 | `GET /reportes/anticipos` responde `501`                                                                                                           |
| Recordatorios a los aprobadores de solicitudes pendientes                     | RF-NOT-08     | Posterior   | Sin implementar; el plazo sería configurable                                                                                                       |

## 13. Pruebas

```bash
# Backend de CU-04 (las de base de datos usan DATABASE_URL, cada suite con su base temporal)
DATABASE_URL=postgres://alfa:alfa@localhost:5432/alfa npm test -w backend -- cu04
npm test -w frontend -- notificaciones
```

- **163 pruebas del backend** (con las tres historias integradas): 85 de integración con PostgreSQL
  y 78 unitarias.

| Suite                                        | Pruebas | Qué cubre                                                                                                                               |
| -------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pruebas/notificaciones.integracion.test.ts` | 59      | Avisos según la tabla de destinatarios con el flujo real de CU-01, reglas, idempotencia, fallos por destinatario y la API de la bandeja |
| `pruebas/correos-bd.integracion.test.ts`     | 9       | El worker contra PostgreSQL: `ENVIADO`, reintentos 1 a 3, `FALLIDO` sin violar el `CHECK`, reentregas                                   |
| `pruebas/worker-proceso.integracion.test.ts` | 1       | El proceso real del worker sigue vivo al cortar una conexión ociosa de su pool                                                          |
| `pruebas/dashboard.integracion.test.ts`      | 16      | Dashboard con solicitudes reales de CU-01: cifras exactas, orden, forma del esquema, aislamiento, roles y errores                       |
| `pruebas/mensajes.test.ts`                   | 49      | Redacción de los avisos según quién los recibe                                                                                          |
| `pruebas/correos.test.ts`                    | 14      | Lógica de reintentos del procesador de correos                                                                                          |
| `pruebas/encolador.test.ts`                  | 9       | Encolado en pg-boss                                                                                                                     |
| `pruebas/cableado.test.ts`                   | 6       | El servicio real está registrado, las rutas reciben las dependencias y los reportes de anticipos siguen pendientes                      |

- **38 pruebas del frontend**: 17 de la bandeja (incluido el enlace al dashboard solo para RRHH y
  Finanzas) y 21 del dashboard (carga, error, sin sesión, roles, ceros, etiquetas, montos y cambio
  de sesión).
- **Cobertura del módulo en el backend:** 97,59 % de líneas (`worker.ts` queda fuera de la medición,
  aunque lo ejecuta una prueba real). En el frontend, `modules/notificaciones/paginas` tiene 100 % de líneas.

## 14. Archivos

| Archivo                                                               | Contenido                                                                   |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `backend/src/modules/notificaciones/rutas/rutas-notificaciones.ts`    | Endpoints de la bandeja y de los reportes, con sus roles y validación (zod) |
| `servicios/servicio-notificaciones-pg.ts`                             | Suscripción a los eventos: destinatarios, avisos por canal y encolado       |
| `servicios/servicio-bandeja.ts`                                       | Bandeja del usuario: listar y marcar como leído                             |
| `dominio/mensajes.ts`                                                 | Título y texto de cada aviso según el evento y quién lo recibe              |
| `servicios/encolador-correos.ts`                                      | Cola `correos` de pg-boss, del lado del API                                 |
| `servicios/procesador-correos.ts` y `backend/src/worker.ts`           | El worker: envío por SMTP, reintentos y estado `ENVIADO` o `FALLIDO`        |
| `contrato.ts`, `index.ts`, `mock.ts`, `contexto.ts`, `datos/filas.ts` | Contrato, exportaciones, mock, contexto de las rutas y conversión de filas  |
| `frontend/src/modules/notificaciones/`                                | Bandeja de avisos, dashboard y sus estilos y pruebas                        |
| `frontend/src/modules/notificaciones/api.ts`                          | Cliente de la API                                                           |

## Sprint 2: notificaciones de RRHH al personal (Brief v1.1)

En el Brief v1.1 esta épica se llama **Gestión de notificaciones** y son las notificaciones que el
Administrador de RRHH envía a todo el personal de su empresa. Los avisos de cada solicitud (secciones
2 a 6) siguen igual, pero en el Brief pertenecen a la épica de solicitudes. El dashboard (sección 7)
sigue disponible en `/reportes`, pero en el menú lo reemplaza «Consultar solicitudes».

| Historia               | Endpoint                                                       | Quién                 |
| ---------------------- | -------------------------------------------------------------- | --------------------- |
| Crear notificación     | `POST /comunicados`                                            | Administrador de RRHH |
| Consultar notificación | `GET /comunicados` (enviadas, con cuántos la leyeron)          | Administrador de RRHH |
|                        | `GET /comunicados/recibidos` y `PATCH /comunicados/{id}/leido` | Toda la empresa       |
| Modificar notificación | `PUT /comunicados/{id}`                                        | Administrador de RRHH |
| Eliminar notificación  | `DELETE /comunicados/{id}`                                     | Administrador de RRHH |

- Llega a todas las personas activas de la empresa, menos a quien la escribe, y por correo si está activo.
- Cada empresa ve solo las suyas (RN-13): una de otra empresa responde 404.
- Se auditan `COMUNICADO_CREADO`, `COMUNICADO_MODIFICADO` y `COMUNICADO_ELIMINADO` dentro de la transacción.
- Eliminar no borra la fila: marca `fecha_eliminacion` y deja de verse.
- Pantallas: «Notificaciones» en el menú de RRHH (`/comunicados`) y la sección «Notificaciones de
  RRHH» en «Avisos».
- Pruebas: `backend/src/modules/notificaciones/pruebas/comunicados.integracion.test.ts` y
  `frontend/src/modules/notificaciones/pruebas/comunicados.test.tsx`.
