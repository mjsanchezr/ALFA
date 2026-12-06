# CU-03 Gestión de empleados

**Responsable:** Miguel Goncalves · **Revisión cruzada:** CU-01 Solicitudes (Mario Sánchez)
**Estado:** MVP implementado (v1.0, entrega del 6 de octubre de 2026): historias #24 (cálculo de la garantía y del saldo) y #13 (registrar, modificar, desactivar y consultar empleados)

CU-03 es dueño de los empleados y de su saldo de anticipo (tablas `empleado` y `saldo_disponible`).
Registra a las personas de la nómina, calcula cuánto pueden anticipar y deja que el empleado vea
lo suyo. El detalle de cada endpoint está en [`docs/api/openapi.yaml`](../api/openapi.yaml).

## 1. Qué cubre

| Requerimiento | Qué hace                                                                 | Historia  |
| ------------- | ------------------------------------------------------------------------ | --------- |
| RF-EML-01     | Registrar, modificar, desactivar y consultar empleados, incluida el área | #13       |
| RF-EML-02     | Calcular la garantía de prestaciones (RN-01)                             | #24       |
| RF-EML-03     | Calcular el saldo disponible (RN-02 y RN-03)                             | #24       |
| RF-EML-04     | El empleado consulta sus propios datos y su saldo                        | #13 y #24 |

Los criterios de aceptación de la historia #13 y dónde se cumplen:

- **Registro con cédula, nombre, área, cargo, salario integral y fecha de ingreso:** `POST /empleados`.
- **Cédula duplicada en la misma empresa → 409** (en otra empresa se permite).
- **Listado paginado** con búsqueda por cédula o nombre y filtro por área: `GET /empleados`.
- **El empleado solo consulta sus propios datos:** `GET /empleados/{id}` responde `403` si el id no es el suyo.
- **Desactivar conserva el historial de solicitudes:** `DELETE /empleados/{id}` solo cambia `activo`.

Reglas de negocio aplicadas: **RN-01** a **RN-03** (garantía, tope y disponible), **RN-13**
(aislamiento por empresa) y **RN-14** (eliminar es desactivar). Casos de uso: UC-03.1 (registrar,
modificar, desactivar y consultar) y UC-03.3 (calcular garantía y saldo).

Queda para la **iteración 2** (3 de noviembre):

- **Importar la nómina por CSV** (RF-EML-05, UC-03.2): `POST /empleados/importar` responde `501`.
- **Recalcular los saldos al cierre de cada trimestre** (RF-EML-06). En el MVP el saldo se
  recalcula cuando se registra el empleado, cuando cambia su salario o su fecha de ingreso, en
  cada cambio de estado de una solicitud (lo pide CU-01) y cada vez que se consulta
  `GET /empleados/{id}/saldos`; lo que falta es el recálculo automático por calendario.
- **Crear la cuenta de usuario desde el alta.** Si el cuerpo del alta trae `crearUsuario`, responde
  `400` con un mensaje claro: la cuenta se crea desde _Usuarios de la empresa_ (CU-02).
- **Desactivar también la cuenta del empleado.** Hoy desactivar al empleado no toca su usuario
  (RN-14: no se modifica nada más). Un empleado inactivo puede ingresar y consultar sus datos,
  pero CU-01 no le deja crear solicitudes nuevas (`422 EMPLEADO_INACTIVO`).

## 2. El cálculo de la garantía y del saldo (UC-03.3)

Todo se calcula en **céntimos enteros** (`BigInt`, `backend/src/modules/empleados/dominio/calculo.ts`):
no hay punto flotante en ninguna cuenta con dinero, así que los resultados son exactos al céntimo
(RNF-08). En la API y en la base los montos son texto con dos decimales (`"2853.33"`,
`NUMERIC(14,2)`).

| Paso                        | Regla                                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Meses completos de servicio | Un mes se cumple cuando hoy alcanza el día de ingreso de ese mes; si el mes no tiene ese día, cuenta su último día (ingreso 31-ene → el 28-feb ya es 1 mes). Ingreso futuro: 0 |
| Días de garantía (RN-01)    | 15 días por cada **trimestre completo**, más 2 días por cada año de servicio **a partir del primero** (el primer año no suma), con un máximo de 30 días adicionales            |
| Garantía acumulada          | `salario × días / 30`, redondeada al céntimo más cercano (mitades hacia arriba), con un solo redondeo al final                                                                 |
| Tope del anticipo (RN-02)   | El porcentaje del tipo de anticipo sobre la garantía (75 % si el tipo no define uno), **truncado** al céntimo: nunca supera el porcentaje                                      |
| Disponible (RN-03)          | `tope − pagado − comprometido`, nunca negativo                                                                                                                                 |

- **Pagado:** suma del monto aprobable de las solicitudes `PAGADA`.
- **Comprometido:** suma del monto aprobable de las solicitudes `EN_REVISION`, `APROBADA` y
  `PAGO_INSTRUIDO`. Ambos los entrega CU-01 con `montosPorEmpleado`.
- **"Hoy"** es la fecha de Caracas (America/Caracas), no la del servidor ni la de UTC.
- En el MVP solo el anticipo de **prestaciones** tiene saldo. Se guarda una fila por empleado y
  tipo en `saldo_disponible`, con la fecha del cálculo.

**Ejemplo.** Ana gana 400,00 (salario integral mensual) e ingresó el 16-ene-2023. El 30-sep-2026:

1. Meses completos: **44** (el 16-sep-2026 cumplió el mes 44 y el día 30 ya pasó el 16).
2. Días de garantía: 14 trimestres × 15 = 210, más 4 por los años de servicio (3 años: el primero
   no suma y los otros dos suman 2 días cada uno) = **214 días**.
3. Garantía: 400,00 × 214 / 30 = 2.853,333… → **2.853,33**.
4. Tope al 75 %: 2.853,33 × 0,75 = 2.139,9975 → **2.139,99** (truncado).
5. Si ya tiene 300,00 pagados y 100,00 comprometidos: disponible = 2.139,99 − 300,00 − 100,00 =
   **1.739,99**.
6. El 16-oct-2026 cumple el mes 45: 15 trimestres + 4 = 229 días → garantía 3.053,33 y tope
   2.289,99. El saldo crece con el tiempo.

El caso de la sección 9.1 del documento del proyecto (garantía 1.000,00 → tope 750,00; pagado
300,00 → disponible 450,00) sale, por ejemplo, de un salario de 500,00 con 12 meses de servicio:
4 trimestres = 60 días → 500,00 × 60 / 30 = 1.000,00.

**Cuándo se calcula y se guarda el saldo:**

| Momento                                                 | Qué pasa                                                                                                                                  |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /empleados`                                       | Se crea el saldo de cada tipo activo de prestaciones de la empresa, con pagado y comprometido en `0.00`, en la misma transacción del alta |
| `PUT /empleados/{id}` cambia salario o fecha de ingreso | Se recalcula el saldo de esos tipos en la misma transacción, con lo pagado y comprometido reales de CU-01                                 |
| `GET /empleados/{id}/saldos`                            | Recalcula y devuelve el saldo de cada tipo activo de prestaciones                                                                         |
| `recalcularSaldo` (contrato)                            | CU-01 lo pide tras cada cambio de estado de una solicitud (RN-03)                                                                         |
| `obtenerSaldo` (contrato)                               | Devuelve el saldo guardado; si el empleado válido aún no tiene fila, la calcula y la guarda                                               |

Los cálculos del mismo empleado y tipo se turnan en memoria: uno viejo no pisa a uno más
reciente cuando dos cambios de estado llegan casi a la vez.

**Suposiciones declaradas, pendientes de verificar (issue #7).** RN-01, RN-02 y RN-06 resumen la
LOTTT y deben contrastarse con el texto oficial antes de darse por definitivas (no sustituyen una
opinión legal). Mientras tanto, el código asume:

1. **Art. 142 LOTTT como lo resume RN-01:** 15 días por trimestre completo y 2 días adicionales por
   cada año de servicio a partir del primero, acumulativos hasta 30. Esos tres números son
   constantes (`DIAS_POR_TRIMESTRE`, `DIAS_ADICIONALES_POR_ANIO`, `TOPE_DIAS_ADICIONALES`) en
   `dominio/calculo.ts`, el único lugar donde viven: si la verificación cambia alguno, se corrige ahí.
2. **El salario integral es mensual** y el salario diario es `salario / 30`.
3. **Tope del 75 %** (Art. 144 LOTTT, RN-02) cuando el tipo de anticipo no define un porcentaje.
4. **Cómo se cuenta un mes de servicio** (regla del día de ingreso de la tabla anterior) y el
   redondeo: la garantía al céntimo más cercano y el tope truncado.

## 3. Endpoints y comportamiento

| Endpoint                     | Quién                                      | Qué hace                                                                                    |
| ---------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `GET /empleados`             | Administrador de RRHH                      | Lista paginada de los empleados **de su empresa**, con búsqueda y filtros                   |
| `POST /empleados`            | Administrador de RRHH                      | Registra al empleado y su saldo → `201` con el `Empleado`                                   |
| `GET /empleados/{id}`        | Administrador de RRHH y el propio empleado | Datos del empleado                                                                          |
| `PUT /empleados/{id}`        | Administrador de RRHH                      | Modifica nombre, área, cargo, salario integral o fecha de ingreso → `200` con el `Empleado` |
| `DELETE /empleados/{id}`     | Administrador de RRHH                      | Desactiva (RN-14) → `204`                                                                   |
| `GET /empleados/{id}/saldos` | Administrador de RRHH y el propio empleado | Saldo por tipo de anticipo, recalculado al consultar                                        |
| `POST /empleados/importar`   | —                                          | `501`: llega en la iteración 2                                                              |

### Datos que se validan (alta y modificación)

Un dato inválido responde `400 VALIDACION` con `detalles: [{ campo, mensaje }]`, un mensaje por
campo y escrito para quien llena el formulario.

| Campo             | Regla                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `cedula`          | `V` o `E`, un guion y de 6 a 9 dígitos (`V-12345678`). Se recorta y se guarda en mayúsculas. **No se puede modificar**                       |
| `nombre`          | De 1 a 200 caracteres (recortado)                                                                                                            |
| `area`, `cargo`   | De 1 a 100 caracteres (recortados)                                                                                                           |
| `salarioIntegral` | Texto con dos decimales (`"1500.00"`), mayor que cero y de hasta 10 cifras enteras (máximo `9999999999.99`)                                  |
| `fechaIngreso`    | Fecha real `AAAA-MM-DD`, no anterior al 1-ene-1950 ni posterior a hoy (hora de Caracas)                                                      |
| `PUT`             | Exige al menos un campo y rechaza los que no existen o no se pueden cambiar (la cédula, `activo`, `empresaId`…): la modificación es estricta |
| `crearUsuario`    | Si viene en el alta, `400` (iteración 2); no se ignora en silencio                                                                           |

Un salario enorme con una fecha de ingreso muy antigua podría dar una garantía que no cabe en
`NUMERIC(14,2)`. En ese caso responde `400` con un mensaje claro (campo `salarioIntegral`) y no
queda nada guardado; nunca un error interno.

### Listado (`GET /empleados`)

- **Paginado** (RNF-04): `pagina` (desde 1) y `tamanoPagina` (de 1 a 100, 20 por defecto). La
  respuesta es `{ datos, pagina, tamanoPagina, total }`; el `total` se cuenta aparte, así que una
  página más allá del final viene vacía pero informa cuántos hay.
- `buscar`: cédula **o** nombre, sin distinguir mayúsculas y en cualquier parte del texto. Los
  comodines de LIKE que escriba la persona (`%`, `_` y `\`) se escapan: buscar `100%` encuentra
  solo lo que dice "100%".
- `area`: coincidencia exacta (distingue mayúsculas). `activo`: `true` o `false`; sin él, trae
  activos e inactivos. Una búsqueda o un área vacías equivalen a no filtrar.
- Orden por nombre y, a igualdad, por id. Solo los empleados de la empresa del token.

### Alta, modificación y desactivación

- **Alta.** En **una transacción**: inserta el empleado, guarda el saldo de cada tipo activo de
  prestaciones de la empresa y escribe la auditoría. Una cédula repetida **en la misma empresa**
  (activa o inactiva) responde `409 DUPLICADO` con "Ya existe un empleado con esa cédula en la
  empresa"; la misma cédula en otra empresa se permite. Si dos altas simultáneas traen la misma
  cédula, una da `201` y la otra `409`.
- **Modificación.** Bloquea la fila del empleado, así que dos cambios o una desactivación a la vez
  se turnan. Un empleado inactivo responde `409 EMPLEADO_INACTIVO`. Si cambia el salario o la
  fecha de ingreso, recalcula el saldo **en la misma transacción**. Si los valores enviados son
  los que ya tiene el empleado, responde `200` sin escribir, sin recalcular y sin auditar.
- **Desactivación.** Solo pone `activo = false`: no borra ni toca solicitudes, saldos ni
  usuarios. Es **idempotente**: desactivar a quien ya está inactivo también da `204` y no repite
  la auditoría.

Lo que se necesita de otros módulos (los tipos de anticipo de CU-02 y los montos de CU-01) se
consulta **antes** de abrir la transacción, para no retener una conexión mientras otro módulo
responde.

### Errores

| Código | `codigo`            | Cuándo                                                                                        |
| ------ | ------------------- | --------------------------------------------------------------------------------------------- |
| `400`  | `VALIDACION`        | Dato inválido, cuerpo sin datos, campo de más, `crearUsuario` o parámetro de listado inválido |
| `401`  | `NO_AUTENTICADO`    | Sin token o token inválido                                                                    |
| `403`  | `ACCESO_DENEGADO`   | Rol sin permiso, empleado de otra empresa (RN-13) o un empleado que pide a otra persona       |
| `404`  | `NO_ENCONTRADO`     | El empleado no existe o el id está mal formado                                                |
| `409`  | `DUPLICADO`         | Cédula repetida en la misma empresa                                                           |
| `409`  | `EMPLEADO_INACTIVO` | Modificar a un empleado inactivo                                                              |

> El contrato congelado `openapi.yaml` no documenta el `409 EMPLEADO_INACTIVO` de `PUT` ni el
> `400` de `crearUsuario`; no se edita aquí. Quedan descritos en este documento.

## 4. Aislamiento y seguridad

- **La empresa sale solo del token** (`empresaDelUsuario`), nunca de la URL, del cuerpo ni de un
  parámetro: un `empresaId` en el cuerpo o en la consulta se ignora, y el cuerpo de la
  modificación que lo trae se rechaza. Todas las consultas filtran por ella (RN-13).
- **Un empleado de otra empresa que existe → `403`** (caso "Aislamiento" de la sección 9.1: RRHH
  de la empresa A consulta un empleado de la B). Un empleado que no existe o un id mal formado →
  `404`. El `403` no revela ningún dato del empleado. (CU-01 responde `404` para las solicitudes
  ajenas; aquí el documento del proyecto pide `403`.)
- **Quién puede qué** (matriz de impacto):

  | Rol                                                 | Listar, registrar, modificar y desactivar | Consultar un empleado y su saldo |
  | --------------------------------------------------- | ----------------------------------------- | -------------------------------- |
  | Administrador de RRHH                               | Sí, de su empresa                         | Sí, de su empresa                |
  | Empleado                                            | No (`403`)                                | Solo el suyo (`403` el de otros) |
  | Tesorería, Finanzas, administrador de la plataforma | No (`403`)                                | No (`403`)                       |

  Un empleado no puede modificar sus propios datos ni desactivarse: no podría subirse el salario.

- **SQL siempre parametrizado.** El único texto del usuario que llega a un patrón `LIKE` es la
  búsqueda, y se escapa.
- **Auditoría** (RF-EMR-06), con el contrato de CU-02 (`registrarAuditoria`), llamada **dentro de
  la transacción y antes del `COMMIT`**: si la auditoría falla, se revierte el cambio. Nunca hay
  un cambio sensible sin su registro.

  | Acción                 | Cuándo                   | `detalle`                                                               |
  | ---------------------- | ------------------------ | ----------------------------------------------------------------------- |
  | `EMPLEADO_REGISTRADO`  | Alta                     | `{ tiposConSaldo }`: ids de los tipos para los que se creó saldo        |
  | `EMPLEADO_MODIFICADO`  | Modificación con cambios | `{ campos, saldoRecalculado }`: **nombres** de los campos que cambiaron |
  | `EMPLEADO_DESACTIVADO` | Primera desactivación    | `{ campos: ['activo'] }`                                                |

  El `detalle` lleva nombres de campos, **nunca el salario** (privacidad); la tabla
  `registro_auditoria` es inmutable y no se puede corregir después.

- **Mensajes para personas.** Los errores dicen "Ya existe un empleado con esa cédula en la
  empresa", no códigos internos. Y si algo falla, la API responde el error: no devuelve datos de
  contingencia inventados.

## 5. Cómo lo usan CU-01 y CU-02 (contrato)

`ServicioEmpleadosPg` (`backend/src/modules/empleados/servicios/servicio-empleados-pg.ts`) implementa el contrato
`ServicioEmpleados` (`contrato.ts`) sobre PostgreSQL y está registrado en `dependencias.ts`. Las
rutas reciben `{ db, deps }` desde `app.ts`. `ServicioEmpleadosMock` queda para las pruebas.

| Método                                           | Lo usa | Para qué                                                                                                                                  |
| ------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `obtenerEmpleado(empresaId, empleadoId)`         | CU-01  | Comprobar que el empleado existe y está activo al crear la solicitud, y mostrar sus datos básicos (nombre, cédula y área) en las bandejas |
| `obtenerEmpleado(empresaId, empleadoId)`         | CU-02  | Validar que el `empleadoId` de un usuario con rol Empleado existe en esa empresa                                                          |
| `obtenerSaldo(empresaId, empleadoId, tipoId)`    | CU-01  | Tomar el tope (RN-02) para fijar el monto aprobable. Si el empleado válido no tiene fila de saldo, se calcula y se guarda                 |
| `recalcularSaldo(empresaId, empleadoId, tipoId)` | CU-01  | Actualizar el saldo tras cada cambio de estado que afecte lo pagado o lo comprometido (RN-03)                                             |

Todos filtran por `empresaId` (RN-13): un empleado de otra empresa, un id mal formado o un
empleado inexistente devuelven `null` en `obtenerEmpleado` y `obtenerSaldo`, y un error claro en
`recalcularSaldo`.

**Lo que CU-03 consume:**

- **CU-02:** `listarTiposAnticipo` y `obtenerTipoAnticipo` (qué tipos tienen saldo y con qué
  porcentaje de tope) y `registrarAuditoria`.
- **CU-01:** `montosPorEmpleado` (lo pagado y lo comprometido).

Las altas, modificaciones y desactivaciones (`ServicioGestionEmpleados`) son de las rutas de este
módulo: no forman parte del contrato que ven los demás.

## 6. Pantallas

La ruta `/empleados` muestra una pantalla distinta según el rol:

| Quién                            | Qué ve                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrador de RRHH            | _Empleados_: listado paginado con búsqueda por cédula o nombre, filtro por área y por activos, inactivos o todos. Por fila: **Ver saldo**, **Editar** y **Desactivar** (con confirmación). Botón **Registrar empleado** |
| Empleado                         | _Mi información_: sus datos y su saldo por tipo de anticipo (garantía, tope, pagado, comprometido y disponible, con la fecha del cálculo)                                                                               |
| Sin sesión                       | Se redirige al inicio de sesión                                                                                                                                                                                         |
| Tesorería, Finanzas y plataforma | Un aviso de que la sección no aplica a su rol                                                                                                                                                                           |

- El formulario de alta y edición valida en el navegador con los mismos criterios de la API,
  acepta montos como `1.500,50` y muestra junto a cada campo lo que el servidor rechace (cédula
  repetida, errores `400` por campo). En la edición la cédula se ve pero no se cambia, y solo se
  envía lo que cambió.
- Los montos se muestran con `formatoMonto` y las fechas con `formatoFecha`; el estado de cada
  empleado se muestra como "Activo" o "Inactivo".
- Accesible: etiquetas en cada campo, errores y avisos con `role="alert"` y `role="status"`, foco
  en el primer campo al abrir el formulario y en "Cancelar" al pedir una confirmación. Responsive
  desde 360 px (en pantallas angostas cada fila del listado se vuelve una tarjeta), con estados
  de carga, error y vacío.
- Revisadas con la API real entre 360 y 1920 px: nada se desplaza en horizontal. Hasta 1299 px el
  listado se muestra como tarjetas; en escritorio, las acciones de cada fila son botones con ícono
  (Ver saldo, Editar, Desactivar), con el nombre completo en `aria-label` y `title`.

## 7. Cómo probarlo

```bash
# Backend (necesita PostgreSQL) y frontend
DATABASE_URL=postgres://alfa:alfa@localhost:5432/alfa npm test -w backend -- cu03
npm test -w frontend -- empleados
```

- **Backend, 447 pruebas** de CU-03:
  - 169 de integración con PostgreSQL de la gestión (`pruebas/empleados.integracion.test.ts`): alta, validación
    campo por campo, cédula duplicada (también simultánea), listado, búsqueda y comodines, RN-13,
    roles, modificación con recálculo del saldo con montos reales, desactivación idempotente y
    con historial, y la atomicidad (una auditoría caída revierte el alta, el cambio y la
    desactivación).
  - 47 de integración del saldo (`pruebas/saldos.integracion.test.ts`) y 89 unitarias del cálculo
    (`pruebas/calculo.test.ts`).
  - 142 unitarias de la validación de la entrada (`pruebas/esquemas.test.ts`).
- **Frontend, 92 pruebas** de las pantallas de empleados (RRHH, empleado, sin sesión y roles sin
  acceso, y la validación del formulario) y una del cliente de la API.
- **Cobertura del módulo** `empleados`: 99,4 % de líneas (`dominio/calculo.ts` al 100 %, con un umbral de
  90 % en `jest.config.js`).

## 8. Decisiones y límites conocidos

| #      | Decisión                                                                                      | Motivo                                                                                                                                                                                                                                                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CU03-1 | La auditoría usa el contrato de CU-02 y se llama dentro de la transacción, antes del `COMMIT` | Si falla, se revierte el cambio. Va por otra conexión del pool: una escritura ocupa dos a la vez, y si el `COMMIT` fallara justo después, quedaría el registro de un cambio que no ocurrió (nunca al revés)                                                                                                                                                           |
| CU03-2 | Una modificación sin cambios reales responde `200` sin escribir, recalcular ni auditar        | Evita una auditoría "modificado" vacía y recalcular el saldo sin motivo                                                                                                                                                                                                                                                                                               |
| CU03-3 | Un salario enorme con una fecha de ingreso muy antigua da `400`                               | La garantía crece con la antigüedad y puede no caber en `NUMERIC(14,2)`; es un dato inválido, no un error del servidor                                                                                                                                                                                                                                                |
| CU03-4 | La fila se bloquea con `FOR NO KEY UPDATE`                                                    | Serializa dos modificaciones o una desactivación, sin frenar a CU-01, que solo referencia al empleado por clave foránea                                                                                                                                                                                                                                               |
| CU03-5 | Un empleado de otra empresa → `403` (y no `404`)                                              | Lo pide el caso "Aislamiento" de la sección 9.1                                                                                                                                                                                                                                                                                                                       |
| CU03-6 | El filtro por área es una coincidencia exacta (distingue mayúsculas)                          | Filtrar por área es elegir una de las áreas ya registradas; la búsqueda flexible (por parte del texto y sin mayúsculas) es `buscar`                                                                                                                                                                                                                                   |
| CU03-7 | `ErrorDeApi` (`frontend/src/shared/api/cliente.ts`) conserva ahora los `detalles` del error   | Sin ellos, la pantalla no podía mostrar los errores `400` junto a cada campo. El cambio es opcional y no afecta a las demás pantallas                                                                                                                                                                                                                                 |
| CU03-8 | Al modificar, lo pagado y lo comprometido se leen de CU-01 antes de abrir la transacción      | No se retiene una conexión mientras CU-01 responde. Si en ese instante un cambio de estado de CU-01 confirma, el saldo guardado puede quedar un momento con los montos anteriores hasta el siguiente recálculo. CU-01 no depende de ellos (calcula lo pagado y lo comprometido en vivo y solo toma de CU-03 el tope) y `GET /empleados/{id}/saldos` siempre recalcula |

## 9. Archivos

| Archivo                                                  | Contenido                                                                                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/src/modules/empleados/rutas/rutas-empleados.ts` | Endpoints y roles                                                                                                                      |
| `dominio/esquemas.ts`                                    | Validación de la entrada (zod) y escape de los comodines de la búsqueda                                                                |
| `servicios/servicio-gestion-empleados.ts`                | Listado, consulta, alta, modificación y desactivación, con su transacción y su auditoría                                               |
| `dominio/calculo.ts`                                     | Garantía, tope y disponible en céntimos                                                                                                |
| `servicios/servicio-empleados-pg.ts`                     | Contrato para los demás módulos y el saldo por tipo (`datos/saldos.ts` lo calcula y lo guarda)                                         |
| `contexto.ts`, `datos/filas.ts`                          | Contexto de las rutas y conversión de filas (el 404 y 403 de un empleado es `cargarEmpleadoAutorizado`, de `ServicioGestionEmpleados`) |
| `frontend/src/modules/empleados/`                        | `Empleados` (por rol), `GestionEmpleados`, `FormularioEmpleado`, `SaldoEmpleado`, `MiInformacion`, `validacion.ts` y `empleados.css`   |
| `frontend/src/modules/empleados/api.ts`                  | Cliente de la API                                                                                                                      |

## 10. Sprint 2 (Brief v1.1)

- **Modificar empleado:** ya cumplida desde el MVP. Al cambiar el salario o la fecha de ingreso el
  saldo se recalcula en la misma transacción y se audita `EMPLEADO_MODIFICADO` con
  `saldoRecalculado` (pruebas en `backend/src/modules/empleados/pruebas/empleados.integracion.test.ts`).
- **Eliminar empleado:** la confirmación de «Desactivar» cuenta las solicitudes del empleado en
  revisión o con el pago instruido y lo advierte antes de darlo de baja.
