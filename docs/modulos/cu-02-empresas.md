# CU-02 Gestión de empresas + seguridad

**Responsable:** Marcel Garavito · **Revisión cruzada:** CU-04 Notificaciones (José Berroterán)
**Estado:** MVP implementado y en `develop` (PR #16, #17, #18 y #19; issues #9 a #12)

CU-02 es la base de los demás módulos. Registra las empresas cliente con su configuración,
gestiona los usuarios y sus roles, autentica, registra el consentimiento de datos y escribe la
auditoría. El detalle de cada endpoint está en [`docs/api/openapi.yaml`](../api/openapi.yaml).

## 1. Qué cubre

| Requerimiento | Qué hace                                                               | PR        |
| ------------- | ---------------------------------------------------------------------- | --------- |
| RF-EMR-04     | Inicio de sesión con correo y contraseña; recuperación de contraseña   | #16       |
| RF-EMR-01     | Registrar, modificar, desactivar y consultar empresas                  | #17       |
| RF-EMR-02     | Configurar tipos de anticipo; "prestaciones sociales" viene precargado | #17       |
| RF-EMR-03     | Usuarios y roles de la empresa                                         | #18       |
| RF-EMR-05     | Consentimiento de datos antes de la primera solicitud                  | #19       |
| RF-EMR-06     | Auditoría inmutable de los eventos sensibles                           | #16 a #19 |

Queda para la **iteración 2** (3 de noviembre): configurar aprobadores y destinatarios
(RF-EMR-07) y consultar la auditoría con filtros (RF-EMR-08). El 2FA opcional (RF-EMR-09) pasa a
una entrega posterior. Esos endpoints responden `501`.

## 2. Autenticación (RF-EMR-04, RNF-01)

| Endpoint                       | Qué hace                                                                                                                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`             | Verifica correo y contraseña (bcrypt) y emite el JWT con `rol`, `empresaId` y `empleadoId`, que vence en 60 minutos o menos |
| `POST /auth/recuperar-clave`   | Responde `202` **siempre**; si la cuenta existe y está activa, envía un enlace por correo que vence en 30 minutos           |
| `POST /auth/restablecer-clave` | Cambia la contraseña (mínimo 8 caracteres, máximo 72 bytes por el límite de bcrypt) → `204`                                 |
| `GET /auth/yo`                 | Usuario autenticado y si ya aceptó el consentimiento; rechaza el token de una cuenta desactivada                            |
| `POST /auth/consentimiento`    | El empleado acepta la política de datos vigente (`VERSION_POLITICA_DATOS`)                                                  |

Cómo protege las cuentas:

- **No revela qué correos existen.** Un correo inexistente, una contraseña incorrecta o una
  cuenta inactiva dan el mismo `401 "Correo o contraseña incorrectos"`. Además tardan lo mismo:
  si el correo no existe, compara contra un hash simulado.
- **Enlace de un solo uso sin guardar tokens.** El token para restablecer se firma con el
  secreto del servidor **más el hash actual de la contraseña**. En cuanto la contraseña cambia,
  el enlace deja de servir, sin tabla de tokens ni migración nueva.
- **Cuentas nuevas.** Se crean con una contraseña aleatoria que nadie conoce y reciben por
  correo un enlace (vigente 72 horas) para definir la suya.
- **Correos.** Se guardan en minúsculas, así el inicio de sesión no depende de mayúsculas.
- **Usuarios y empresas desactivados.** No pueden iniciar sesión. Un token ya emitido sigue
  siendo válido hasta que vence (≤ 60 min); `/auth/yo` lo rechaza antes.

## 3. Empresas y tipos de anticipo (RF-EMR-01, RF-EMR-02)

- **Registro** (solo el administrador de la plataforma). En **una sola transacción** crea:
  - la empresa;
  - el tipo "prestaciones sociales": 75%, causales del Art. 144, planilla y presupuesto;
  - las reglas de aviso por defecto según el perfil (RN-10), por la app y por correo;
  - el primer Administrador de RRHH.

  Un RIF o un correo duplicado → `409`, y no queda nada a medias.

- **Formato del RIF**: `J-12345678-9`, con las letras J, G, V, E o P.
- **Consultar (Sprint 2, Brief v1.1):** RRHH consulta su propia empresa y sus tipos de anticipo
  en «Mi empresa», **sin poder cambiarlos** (otra empresa → `403`).
- **Modificar (solo el administrador de la plataforma):** en «Empresas cliente», «Ver y
  modificar» abre la ficha de la empresa: nombre, perfil, moneda y tipos de anticipo. Cada
  cambio queda en la auditoría con el antes y el después (`EMPRESA_MODIFICADA`,
  `CAMBIO_CONFIG`). Cualquier otro rol recibe `403` y no cambia nada.
- **Eliminar = desactivar (RN-14, solo el administrador de la plataforma):** la baja se
  confirma escribiendo el nombre de la empresa. Se conserva todo el historial, sus usuarios ya
  no pueden ingresar y sus tokens dejan de servir (`401`). Repetir la baja no falla ni se
  audita dos veces (`EMPRESA_DESACTIVADA`).
- **Tipos de anticipo** (`PUT /empresas/{id}/tipos-anticipo`, solo el administrador de la
  plataforma; RRHH recibe `403`):
  - Prestaciones no se puede desactivar. Sus causales (RN-06), soportes (RN-07) y tope del
    75% (RN-02) son fijos.
  - Jornada extendida activa exige un `topeMonto` (RN-11).
  - Los tipos que no se envían quedan inactivos.
- **Reglas de aviso**: `GET /empresas/{id}/reglas-notificacion` (solo lectura en el MVP).

## 4. Usuarios y roles (RF-EMR-03)

- RRHH gestiona los usuarios de **su** empresa; el administrador de la plataforma, los de
  cualquiera.
  - Si el id de la empresa en la ruta es de otra empresa → `403`.
  - Si se usa la ruta propia con el id de un usuario ajeno → `404`.
- **Roles que se asignan:** Empleado, Administrador de RRHH, Tesorería (Administración en
  pyme) y Finanzas (Gerencia en pyme). `ADMIN_PLATAFORMA` no se asigna desde una empresa.
- **Rol Empleado:** exige un `empleadoId` de la misma empresa, que se valida con el contrato
  de CU-03.
- **La empresa siempre conserva al menos un Administrador de RRHH activo** →
  `409 ULTIMO_ADMIN_RRHH`. Los administradores se bloquean (`FOR UPDATE`) para que dos
  cambios simultáneos no los quiten a todos.

## 5. Auditoría (RF-EMR-06, RNF-09)

La auditoría se escribe **dentro de la misma transacción** que el cambio: si el cambio se
revierte, la auditoría también. La tabla `registro_auditoria` solo admite `INSERT`.

Acciones que registra CU-02:

| Tipo                | Acciones                                                                         |
| ------------------- | -------------------------------------------------------------------------------- |
| Sesión y contraseña | `LOGIN`, `LOGIN_FALLIDO` (con el motivo), `RECUPERAR_CLAVE`, `RESTABLECER_CLAVE` |
| Empresas            | `EMPRESA_REGISTRADA`, `EMPRESA_MODIFICADA`, `EMPRESA_DESACTIVADA`                |
| Configuración       | `CAMBIO_CONFIG` (con el antes y el después)                                      |
| Usuarios            | `USUARIO_CREADO`, `USUARIO_MODIFICADO`, `USUARIO_DESACTIVADO`                    |
| Datos personales    | `CONSENTIMIENTO`                                                                 |

Los demás módulos auditan con el mismo contrato (`registrarAuditoria`). Por ejemplo, CU-01
registra así los cambios de estado de las solicitudes y las descargas de soportes.

## 6. Contrato para los demás módulos

`ServicioEmpresasPg` (`backend/src/modules/empresas/servicios/servicio-empresas-pg.ts`) implementa el contrato
`ServicioEmpresas` sobre PostgreSQL y está registrado en `dependencias.ts`.

| Método                                                                            | Lo usa                                        |
| --------------------------------------------------------------------------------- | --------------------------------------------- |
| `obtenerEmpresa`, `obtenerTipoAnticipo`                                           | CU-01 (validar el tipo, datos de la planilla) |
| `tieneConsentimiento`                                                             | CU-01 (antes de la primera solicitud)         |
| `registrarAuditoria`                                                              | Todos                                         |
| `listarReglas`, `listarUsuariosPorRol` (solo activos), `obtenerUsuarioDeEmpleado` | CU-04 (a quién avisar)                        |

Todas filtran por `empresaId` (RN-13). Un id mal formado devuelve vacío en vez de un error
del servidor. Para pruebas sin base de datos existe `ServicioEmpresasMock`.

## 7. Pantallas

| Ruta                                                  | Quién                          | Qué hace                                                                                                                     |
| ----------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `/ingresar`, `/recuperar-clave`, `/restablecer-clave` | Todos                          | Inicio de sesión y recuperación de contraseña                                                                                |
| `/consentimiento`                                     | Empleado                       | Política de datos. Al ingresar, un empleado sin consentimiento llega aquí primero                                            |
| `/empresas`                                           | Administrador de la plataforma | «Empresas cliente»: listado, registro, ficha para modificar (datos y tipos de anticipo) y baja                               |
| `/empresas`                                           | Administrador de RRHH          | «Mi empresa»: consulta su ficha y sus tipos de anticipo, y gestiona usuarios (en pyme se muestran Administración y Gerencia) |

Las pantallas sin sesión (`/ingresar`, recuperar y restablecer la clave, consentimiento) usan el
layout de acceso: la marca a un lado y el formulario al otro. Con sesión, la barra lateral muestra al
usuario (correo y rol) y el botón **Salir**. Sin sesión, cualquier otra ruta lleva a `/ingresar` y,
después de ingresar, vuelve a donde iba. El hook `useSesion` lo usan todas las pantallas.

## 8. Pruebas

- **63 pruebas de integración** con PostgreSQL, cada suite con una base temporal propia.
- **Frontend:** pruebas de autenticación, empresas, usuarios y consentimiento.
- **Cobertura del módulo:** 97,75% de líneas.

## 9. Observaciones de la revisión (no bloqueantes)

Registradas en la revisión del PR #16, para atender en un PR aparte:

1. `crearDependencias()` crea `ServicioEmpresasPg` con `process.env.DATABASE_URL`, mientras
   que `crearApp` usa `env.DATABASE_URL`. Como el pool es único, en desarrollo local sin
   `DATABASE_URL` se ignora el valor por defecto de `env.ts`.
2. `/auth/login` no limita los intentos por correo o IP. Queda para la revisión OWASP de una
   entrega posterior.
3. La tarjeta del usuario en la barra lateral muestra siempre las etiquetas de empresa grande
   ("Tesorería" en vez de "Administración" en una pyme): la sesión no trae el perfil de la empresa.

## 10. Archivos

| Archivo                                                                           | Contenido                                                                   |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `backend/src/modules/empresas/rutas/rutas-empresas.ts`                            | Endpoints, validación (zod) y roles                                         |
| `servicios/servicio-autenticacion.ts`, `dominio/claves.ts`, `servicios/correo.ts` | Login, bcrypt, enlaces de un solo uso y correos propios                     |
| `servicios/servicio-gestion-empresas.ts`                                          | Registro con configuración por defecto, modificación, desactivación y tipos |
| `servicios/servicio-usuarios.ts`                                                  | Usuarios y roles                                                            |
| `servicios/servicio-consentimiento.ts`                                            | `/auth/yo` y consentimiento                                                 |
| `servicios/servicio-empresas-pg.ts`                                               | Contrato para los demás módulos                                             |
| `datos/auditoria.ts`, `contexto.ts`, `datos/filas.ts`                             | Auditoría, contexto de las rutas y conversión de filas                      |
| `frontend/src/modules/empresas/`                                                  | Pantallas de CU-02 y el hook de sesión                                      |
| `frontend/src/modules/empresas/api.ts`                                            | Cliente de la API                                                           |

## 11. Sprint 2: acceso por rol (Brief v1.1)

- **Consultar empresa:** RRHH ve su empresa y sus tipos de anticipo en «Mi empresa», sin poder
  cambiarlos. `PUT /empresas/{id}/tipos-anticipo` responde 403 a RRHH.
- **Modificar empresa:** en «Empresas cliente», «Ver y modificar» abre la ficha: nombre, perfil,
  moneda y tipos de anticipo (componentes `DetalleEmpresa` y `TiposDeAnticipo`).
- **Eliminar empresa:** la baja se confirma escribiendo el nombre; sus usuarios ya no entran y sus
  tokens dejan de servir (#62).
