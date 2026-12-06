# CU-01 Gestión de solicitudes de anticipo

**Responsable:** Mario Sánchez · **Revisión cruzada:** CU-03 Empleados (Miguel Goncalves)
**Estado:** MVP implementado (v1.0, entrega del 6 de octubre de 2026)

Este documento explica qué hace el módulo, cómo está construido y cómo usarlo desde los
demás módulos. El detalle de cada endpoint está en el contrato
[`docs/api/openapi.yaml`](../api/openapi.yaml) (también en http://localhost:3000/api/docs).

## 1. Qué cubre

| Requerimiento | Qué hace                                                             | Dónde                                                                      |
| ------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| RF-SOL-01     | Planilla digital: tipo, causal y monto                               | `POST /solicitudes` · pantalla _Nueva solicitud_                           |
| RF-SOL-02     | Saldo disponible y monto aprobable ajustado **antes de enviar**      | Respuesta del borrador (`saldo`, `montoAjustado`)                          |
| RF-SOL-03     | Soportes PDF, JPG o PNG de hasta 10 MB; los requeridos por la causal | `POST /solicitudes/{id}/soportes`                                          |
| RF-SOL-04     | Procesamiento automático: causal, soportes y monto aprobable         | `POST /solicitudes/{id}/enviar`                                            |
| RF-SOL-05     | Transiciones de estado, incluida la cancelación                      | `POST /solicitudes/{id}/cancelar`                                          |
| RF-SOL-06     | Bandeja de RRHH para aprobar o rechazar con motivo                   | `GET /solicitudes?estado=EN_REVISION` · `PATCH /solicitudes/{id}/decision` |
| RF-SOL-07     | Instrucción de pago con el canal (contabilidad o fideicomiso)        | Se emite al aprobar                                                        |
| RF-SOL-08     | Confirmación del pago por Tesorería o Administración                 | `POST /solicitudes/{id}/confirmacion-pago`                                 |
| RF-SOL-09     | Estatus e historial de las solicitudes propias                       | `GET /solicitudes` · `GET /solicitudes/{id}`                               |

Reglas de negocio aplicadas: **RN-03** (monto disponible), **RN-04** (ajuste en vez de rechazo),
**RN-05** (sin saldo no se envía), **RN-06** (causales del Art. 144), **RN-07** (planilla y
presupuesto), **RN-08** (solo RRHH decide; rechazo con motivo), **RN-09** (ALFA no paga:
instrucción y confirmación) y **RN-13** (aislamiento por empresa).

Queda para la **iteración 2** (3 de noviembre): reembolso por jornada extendida (RF-SOL-10).
Los viáticos (RF-SOL-11) pasan a una entrega posterior. Hasta entonces esos tipos responden
`422 TIPO_NO_DISPONIBLE`.

## 2. El recorrido de una solicitud

```mermaid
sequenceDiagram
    actor E as Empleado
    participant A as ALFA (CU-01)
    participant C3 as CU-03 Empleados
    participant C4 as CU-04 Notificaciones
    actor R as RRHH
    actor T as Tesorería

    E->>A: Planilla (tipo, causal, monto)
    A->>C3: obtenerSaldo → tope
    A-->>E: Borrador + saldo + monto aprobable (ajustado si hace falta)
    E->>A: Adjunta el presupuesto (se guarda cifrado)
    E->>A: Enviar
    A->>A: Genera la planilla PDF, valida causal y soportes,<br/>fija el aprobable con lo pagado y comprometido en vivo
    A->>C4: solicitud_en_revision
    A->>C3: recalcularSaldo
    R->>A: Aprobar (canal de pago)
    A->>A: APROBADA → PAGO_INSTRUIDO + instrucción de pago
    A->>C4: solicitud_aprobada
    T->>A: Confirmar pago (referencia y fecha)
    A->>C4: pago_confirmado
    A->>C3: recalcularSaldo
```

La máquina de estados completa está en [modelo-de-datos.md](../modelo-de-datos.md#máquina-de-estados-de-la-solicitud).
CU-01 no escribe los estados a mano: toda transición pasa por `TRANSICIONES`
(`shared/src/estados.ts`), y una acción que no corresponde al estado actual responde
`409 TRANSICION_INVALIDA`.

### El envío, paso a paso (UC-01.2)

Todo ocurre en **una transacción**. La solicitud nunca queda en `ENVIADA`.

1. Si falta un soporte requerido (el presupuesto) → `422 SOPORTES_INCOMPLETOS` con la lista
   `detalles.faltantes`. La solicitud **sigue en Borrador** (UC-01.1 flujo 3a).
2. Se bloquea el saldo del empleado para ese tipo (`pg_advisory_xact_lock`): si el empleado
   envía dos solicitudes a la vez, se procesan una detrás de la otra.
3. Se calcula `disponible = tope − pagado − comprometido` (RN-03). Si es cero →
   `422 SALDO_CERO` y sigue en Borrador (RN-05).
4. ALFA **genera la planilla en PDF** y la guarda como soporte `PLANILLA` (RN-07).
5. Si la causal no está en el catálogo del tipo → `RECHAZADA` por el sistema, con motivo.
   Si no → `EN_REVISION` con `montoAprobable = mínimo(solicitado, disponible)` (RN-04).
6. Después de confirmar: auditoría, evento para CU-04 y recálculo del saldo en CU-03.

## 3. Montos y saldo

- Los montos viajan como string con dos decimales (`"1500.00"`) y se calculan en
  **céntimos enteros** (`backend/src/modules/solicitudes/dominio/montos.ts`). Nunca se usa punto
  flotante: `0,10 + 0,20` da exactamente `0,30` (RNF-08).
- **De dónde sale cada parte del saldo:**
  - **Tope:** lo aporta CU-03 (`obtenerSaldo`, el 75% de la garantía, RN-02).
  - **Pagado y comprometido:** CU-01 los calcula **en vivo** desde sus propias solicitudes,
    dentro de la transacción. Así el disponible nunca está desactualizado ni se cuenta dos veces.
- **Comprometido** = suma del aprobable en `EN_REVISION`, `APROBADA` y `PAGO_INSTRUIDO`.
- **Las fechas son días de Caracas** (UTC-4): la fecha de pago por defecto, su validación contra
  la fecha de emisión y los filtros `desde`/`hasta` usan `hoyEnCaracas()`. Comparar en UTC
  rechazaba pagos válidos entre las 8 p. m. y la medianoche.
- **Al aprobar** se vuelve a verificar: si el disponible bajó desde el envío (por ejemplo, RRHH
  corrigió el salario), responde `422 SALDO_INSUFICIENTE` y la solicitud no se aprueba.

## 4. Soportes y privacidad (RNF-03)

- El tipo real del archivo se detecta **por su contenido** (firma de los primeros bytes), no
  por la extensión: un `.zip` renombrado a `.pdf` se rechaza (`400 TIPO_ARCHIVO`).
- Más de 10 MB → `413 ARCHIVO_GRANDE`.
- Cada archivo se **cifra con AES-256-GCM** antes de guardarlo (clave `SOPORTES_CLAVE`,
  obligatoria en producción). La etiqueta de GCM y el hash SHA-256 guardado detectan
  cualquier alteración.
- Dónde se guarda: en S3 si existe `S3_ENDPOINT`; si no, en PostgreSQL con
  `ALMACEN_SOPORTES=postgres` (producción y Docker Compose) o en una carpeta local
  (`SOPORTES_DIR`).
- **Descargan** solo el dueño y RRHH de su empresa; Tesorería y Finanzas no. Cada descarga
  queda en `registro_auditoria` como `DESCARGA_SOPORTE`.
- Los soportes se pueden quitar solo mientras la solicitud está en Borrador.

## 5. Quién ve qué

| Rol                            | Pantalla _Solicitudes_                          | Puede                                                                                                                    |
| ------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Empleado                       | _Mis solicitudes_ (solo las suyas)              | Crear, editar el borrador, adjuntar y quitar soportes, enviar, cancelar (Borrador o En revisión), descargar sus soportes |
| Administrador de RRHH          | _Bandeja de RRHH_, abre en "Por revisar"        | Ver las de su empresa, descargar soportes, aprobar eligiendo el canal, rechazar con motivo                               |
| Tesorería / Administración     | _Pagos por confirmar_, abre en "Pago instruido" | Ver las de su empresa, confirmar el pago o registrar una incidencia                                                      |
| Finanzas / Gerencia            | _Solicitudes de la empresa_                     | Consultar                                                                                                                |
| Administrador de la plataforma | —                                               | Nada: las solicitudes son datos de cada empresa (403)                                                                    |

Una solicitud de otra empresa, o de otro empleado, responde `404`: no se revela que existe.

## 6. Contrato para los demás módulos

CU-01 ofrece `ServicioSolicitudes` (`backend/src/modules/solicitudes/contrato.ts`),
implementado sobre PostgreSQL en `ServicioSolicitudesPg` y registrado en `dependencias.ts`.

| Método                                             | Lo usa                                   | Devuelve                                             |
| -------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| `montosPorEmpleado(empresaId, empleadoId, tipoId)` | CU-03, para calcular el saldo disponible | `{ pagado, comprometido }` en string decimal         |
| `obtenerSolicitud(empresaId, solicitudId)`         | CU-04, para armar el texto de sus avisos | La solicitud o `null` (siempre dentro de la empresa) |
| `resumenPorEstadoYTipo(empresaId)`                 | CU-04, para el dashboard (RF-REP-01)     | `{ porEstado, porTipo }` con `cantidad` y `monto`    |

En el resumen, el `monto` de cada grupo es la suma del aprobable (o del solicitado si aún no
hay ajuste), como string decimal. El `empresaId` siempre debe salir del token
(`empresaDelUsuario`), nunca de un parámetro de la URL.

**Eventos que publica** en el bus (los consume CU-04):

| Evento                  | Cuándo                                         | Trae     |
| ----------------------- | ---------------------------------------------- | -------- |
| `solicitud_en_revision` | Envío con validación correcta                  | —        |
| `solicitud_rechazada`   | Rechazo del sistema o de RRHH                  | `motivo` |
| `solicitud_cancelada`   | El empleado cancela desde En revisión          | —        |
| `solicitud_aprobada`    | RRHH aprueba y se emite la instrucción de pago | —        |
| `pago_confirmado`       | Tesorería confirma el pago                     | —        |

Todos llevan `empresaId`, `solicitudId`, `empleadoId` y `ocurridoEn`. CU-01 no decide a quién
avisar: eso lo resuelve CU-04 con las reglas de cada empresa.

**Lo que CU-01 consume:**

- **CU-02:** `obtenerTipoAnticipo`, `tieneConsentimiento`, `registrarAuditoria` y `obtenerEmpresa`.
- **CU-03:** `obtenerEmpleado`, `obtenerSaldo` y `recalcularSaldo`.

Desde el MVP, CU-03 usa su implementación real (`ServicioEmpleadosPg`, #44): el saldo sale de la
tabla `saldo_disponible`, y el flujo funciona con cualquier empleado de la base, también con los del
generador de datos.

## 7. Auditoría

Se registran en `registro_auditoria`, con usuario y fecha:

- **Cada cambio de estado**, con `accion: CAMBIO_ESTADO` y `detalle: { de, accion, a, … }`:
  - `ENVIAR`;
  - `VALIDACION_CORRECTA` o `VALIDACION_FALLIDA`, esta última con el motivo;
  - `APROBAR`;
  - `EMITIR_INSTRUCCION`, con el monto y el canal;
  - `RECHAZAR`, con el motivo;
  - `CANCELAR`;
  - `CONFIRMAR_PAGO`, con la referencia.
- Las incidencias de pago (`INCIDENCIA_PAGO`).
- Las descargas de soportes (`DESCARGA_SOPORTE`).

La auditoría se escribe con el contrato de CU-02 justo después de confirmar la transacción.

## 8. Cómo probarlo

```bash
# Pruebas del módulo (backend con PostgreSQL y frontend)
DATABASE_URL=postgres://alfa:alfa@localhost:5432/alfa npm test -w backend -- cu01
npm test -w frontend -- solicitudes
```

- **68 pruebas del backend:** 31 de integración y 37 unitarias. Cubren los casos de la sección
  15.1 que aplican a CU-01, dos envíos simultáneos, cifrado, permisos y aislamiento.
- **19 pruebas del frontend:** las pantallas de cada rol.
- **Cobertura:** 100% en `dominio/montos.ts`, `dominio/cifrado.ts` y `datos/consultas.ts` (RNF-11).

Para la demo con Docker, después de `docker compose up --build`:

1. Ingresa como empleado → **Solicitudes de anticipo** → **Nueva solicitud**. Pide más de lo
   disponible para ver el ajuste.
2. Adjunta un PDF como presupuesto y envía. Verás la planilla generada entre los soportes.
3. Ingresa como `rrhh@…` → _Bandeja de RRHH_ → abre la solicitud → aprueba por fideicomiso.
4. Ingresa como `tesoreria@…` → _Pagos por confirmar_ → registra la referencia.

## 9. Archivos

| Archivo                                                                                         | Contenido                                                 |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts`                                    | Endpoints, validación (zod), roles y subida de archivos   |
| `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts`                     | Todo el flujo de la solicitud                             |
| `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts`                          | Implementación del contrato para CU-03 y CU-04            |
| `backend/src/modules/solicitudes/dominio/montos.ts`                                             | Aritmética en céntimos y cálculo del aprobable            |
| `backend/src/modules/solicitudes/datos/consultas.ts`                                            | Pagado y comprometido en vivo, y bloqueo del saldo        |
| `backend/src/modules/solicitudes/dominio/planilla.ts`                                           | Planilla en PDF (pdf-lib)                                 |
| `backend/src/modules/solicitudes/dominio/cifrado.ts`, `datos/almacen.ts`, `dominio/archivos.ts` | Cifrado, S3/disco/memoria y detección del tipo de archivo |
| `frontend/src/modules/solicitudes/`                                                             | Bandejas, planilla y detalle con las acciones de cada rol |
| `frontend/src/modules/solicitudes/api.ts`                                                       | Cliente de la API                                         |

## 10. Decisiones del módulo

| #      | Decisión                                                                       | Motivo                                                                           |
| ------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| CU01-1 | La planilla la genera ALFA al enviar; el empleado solo adjunta el presupuesto  | RN-07 dice "planilla generada por ALFA"; evita que se pierda o llegue incompleta |
| CU01-2 | Saldo cero al enviar → no se envía (422), en vez de pasar a Rechazada          | El caso de prueba de la sección 15.1 y RN-05 dicen "no puede enviarse"           |
| CU01-3 | Pagado y comprometido se calculan en vivo en CU-01, con bloqueo                | Evita saldos desactualizados y que dos envíos compartan el mismo disponible      |
| CU01-4 | Se revalida el disponible al aprobar                                           | RNF-08: nunca aprobar por encima de lo disponible                                |
| CU01-5 | Cifrado en la aplicación (AES-256-GCM) y no solo en el almacén                 | Funciona igual en S3, MinIO o disco, y el almacén nunca ve el contenido          |
| CU01-6 | Recursos de otra empresa o de otro empleado → 404                              | No revela que la solicitud existe                                                |
| CU01-7 | Endpoint agregado al contrato: `DELETE /solicitudes/{id}/soportes/{soporteId}` | Poder corregir un soporte equivocado antes de enviar                             |

## 11. Sprint 2: Consultar solicitudes (Brief v1.1)

- **Pagar solicitud** ya está hecha desde el MVP (confirmación de pago, sección 2).
- **Consultar solicitudes:** `GET /solicitudes/totales` da cantidades y montos por estado y por tipo
  con los mismos filtros de `GET /solicitudes` (estado, tipo, empleado, desde y hasta). Lo usan
  RRHH, Tesorería y Finanzas. La pantalla «Consultar solicitudes» (`/consultas`) junta los filtros,
  los totales y la lista; reemplaza al «Dashboard» en el menú (la ruta `/reportes` sigue).
- **Tiempos del recorrido** (PR #85): `GET /solicitudes/totales` trae `tiempos`: promedio de horas
  del envío a la decisión, de la decisión al pago y del envío al pago, decididas en menos de 48 h
  y pendientes con más de 48 h. Salen de `fecha_envio`, `fecha_decision` y `fecha_pago`
  (migración 004), que `actualizarEstado` fija en cada transición.
- **Exportar a Excel** (PR #85): `GET /solicitudes/exportar` devuelve la lista filtrada como CSV
  (`;`, decimales con coma, BOM; hasta 5000 filas) y audita `EXPORTACION_SOLICITUDES`.
- **Constancia del anticipo pagado** (PR #85): `GET /solicitudes/{id}/constancia`, PDF generado con
  `backend/src/modules/solicitudes/dominio/constancia.ts`; 409 si no está pagada; la descargan el dueño, RRHH, Tesorería y Finanzas y se
  audita `DESCARGA_CONSTANCIA`.
- **Recorrido** en el detalle: cada paso con fecha y cuánto tardó.
- Pruebas: `backend/src/modules/solicitudes/pruebas/consultas.integracion.test.ts`,
  `csv.test.ts` (en `backend/src/modules/solicitudes/pruebas/`),
  `frontend/src/modules/solicitudes/pruebas/consultar.test.tsx` y `solicitudes.test.tsx`; de punta a punta,
  `e2e/anticipo.spec.ts`.
