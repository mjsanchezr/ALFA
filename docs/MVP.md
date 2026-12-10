# MVP de ALFA (v1.0): guía para usarlo y entenderlo

Esta guía explica, paso a paso y sin suponer nada, **qué es lo que entregamos**, **dónde está**,
**cómo entrar con cada rol** y **cómo está conectado todo**: GitHub, Render y la base de datos.
Si solo tienes 5 minutos, lee las secciones 1 y 2 y sigue el recorrido de la sección 4.

> **Después del MVP.** Esta guía describe la v1.0. En el Sprint 2 (Brief v1.1) las épicas pasaron a
> llamarse Gestión de solicitudes, de notificaciones, de empleados y de empresas; el «Dashboard»
> es ahora «Consultar solicitudes»; RRHH envía notificaciones a todo el personal; y RRHH solo
> consulta su empresa. El plan y el estado están en el [Sprint 2](sprints/sprint-2.md).

---

## 1. Lo esencial en una tabla

| Qué                                            | Dónde                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| **La aplicación**                              | **https://alfa-oocs.onrender.com**                                            |
| Documentación de la API                        | https://alfa-oocs.onrender.com/api/docs                                       |
| ¿Está viva?                                    | https://alfa-oocs.onrender.com/api/salud → `{"estado":"ok"}`                  |
| Código                                         | https://github.com/mjsanchezr/ALFA (rama `main`, versión `v1.0`)              |
| Servidor (panel de Render)                     | https://dashboard.render.com/web/srv-db39tg60tbcc7384b20g (proyecto **ALFA**) |
| Base de datos (Render)                         | `alfa-db`, PostgreSQL 17, en el mismo proyecto                                |
| Tablero del plan (Trello)                      | https://trello.com/b/qwdA9Ihg/alfa-plan-de-trabajo-equipo-1                   |
| Contraseña de **todos** los usuarios de prueba | **`Alfa2026!`**                                                               |

> **Antes de la demo, abre la aplicación 2 minutos antes.** El plan gratuito de Render "duerme"
> el servidor después de 15 minutos sin visitas. La primera visita lo despierta y tarda
> **unos 50 segundos**; después todo responde al instante.

---

## 2. Usuarios para ver cada interfaz por separado

Todos fueron probados en producción el 7 de octubre de 2026. **Cada pestaña tiene su propia sesión**:
puedes tener a RRHH, a Tesorería y a un empleado abiertos a la vez en el mismo navegador. Abre cada
usuario en una pestaña o ventana **nueva, escribiendo la dirección**; si duplicas una pestaña que ya
tiene sesión, la copia entra con el mismo usuario.

### Empresa grande: _Industrias Demo C.A._

| Rol                        | Correo                                            | Qué ve al entrar                                                           |
| -------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| Administrador de RRHH      | `rrhh@industrias-demo.demo`                       | Bandeja de solicitudes por revisar, empleados, usuarios, avisos, dashboard |
| Tesorería                  | `tesoreria@industrias-demo.demo`                  | Pagos por confirmar y sus avisos                                           |
| Finanzas                   | `finanzas@industrias-demo.demo`                   | Dashboard, solicitudes de la empresa (solo consulta) y avisos              |
| Empleado (con historial)   | `marisol.briones.altamirano@industrias-demo.demo` | Sus datos y saldo, sus solicitudes y avisos                                |
| Empleado (con historial)   | `carmen.espinosa.ochoa@industrias-demo.demo`      | Igual que el anterior                                                      |
| Empleado (sin solicitudes) | `leticia.rosales.benavides@industrias-demo.demo`  | Ideal para crear la **primera** solicitud en la demo                       |

### Empresa pequeña (pyme): _Comercial Pyme Demo C.A._

En una pyme, Tesorería se llama **Administración** y Finanzas se llama **Gerencia** (RN-10).

| Rol                        | Correo                                             |
| -------------------------- | -------------------------------------------------- |
| Administrador de RRHH      | `rrhh@comercial-pyme-demo.demo`                    |
| Administración             | `administracion@comercial-pyme-demo.demo`          |
| Gerencia                   | `gerencia@comercial-pyme-demo.demo`                |
| Empleado (con historial)   | `roberto.preciado.pineda@comercial-pyme-demo.demo` |
| Empleado (sin solicitudes) | `alicia.esparza.briseno@comercial-pyme-demo.demo`  |

### Plataforma (equipo de ALFA)

| Rol                            | Correo            | Qué ve                                                                                            |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------- |
| Administrador de la plataforma | `admin@alfa.demo` | Empresas cliente: registrar, modificar, desactivar. No ve solicitudes (son datos de cada empresa) |

> Los demás empleados de la base también entran con `Alfa2026!`. Sus correos siguen el patrón
> `nombre.apellido.apellido@<empresa>.demo`; RRHH los ve en la pantalla **Empleados**.

---

## 3. Qué hay en cada pantalla

La aplicación abre siempre en el **inicio de sesión** y, al entrar, cada rol cae directo en su pantalla
principal. A la izquierda hay una **barra lateral** con íconos que muestra solo lo que ese rol usa.
En el celular el menú pasa a una barra inferior. En la computadora, abajo
de la barra lateral están el usuario, su rol y el botón **Salir**.

| Rol                            | Barra lateral (la primera opción es la que abre al entrar)  |
| ------------------------------ | ----------------------------------------------------------- |
| Empleado                       | Mis solicitudes · Nueva solicitud · Mi información · Avisos |
| Administrador de RRHH          | Solicitudes · Empleados · Dashboard · Avisos · Mi empresa   |
| Tesorería / Administración     | Pagos · Avisos                                              |
| Finanzas / Gerencia            | Dashboard · Solicitudes · Avisos                            |
| Administrador de la plataforma | Empresas cliente                                            |

Qué hace cada módulo según el rol:

| Módulo                        | Responsable                       | Empleado                         | RRHH                                       | Tesorería / Administración  | Finanzas / Gerencia    | Plataforma       |
| ----------------------------- | --------------------------------- | -------------------------------- | ------------------------------------------ | --------------------------- | ---------------------- | ---------------- |
| **Solicitudes de anticipo**   | CU-01 (Mario)                     | Mis solicitudes, nueva solicitud | Bandeja: aprobar o rechazar                | Confirmar pago o incidencia | Consultar              | —                |
| **Empresas y seguridad**      | CU-02 (Marcel)                    | —                                | Su empresa, tipos de anticipo y usuarios   | —                           | —                      | Empresas cliente |
| **Empleados**                 | CU-03 (Marcel; pruebas de Miguel) | Mis datos y mi saldo             | Registrar, editar, desactivar y ver saldos | —                           | —                      | —                |
| **Notificaciones y reportes** | CU-04 (Marcel; pruebas de José)   | Mis avisos                       | Avisos y enlace al **dashboard**           | Avisos                      | Avisos y **dashboard** | —                |

Capturas tomadas en producción:

| Inicio de sesión (entrada única)   | Menú en el celular                      |
| ---------------------------------- | --------------------------------------- |
| ![Inicio de sesión](mvp/login.png) | ![Menú del celular](mvp/menu-movil.png) |

| RRHH: bandeja de solicitudes             | RRHH: dashboard                      |
| ---------------------------------------- | ------------------------------------ |
| ![Bandeja de RRHH](mvp/rrhh-bandeja.png) | ![Dashboard](mvp/rrhh-dashboard.png) |

| Tesorería: pagos por confirmar        | Plataforma: empresas cliente               |
| ------------------------------------- | ------------------------------------------ |
| ![Tesorería](mvp/tesoreria-pagos.png) | ![Plataforma](mvp/plataforma-empresas.png) |

| Empleado en el celular: mis datos y saldo | Empleado: nueva solicitud                            | Empleado: detalle con instrucción de pago |
| ----------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| ![Mis datos](mvp/empleado-mis-datos.png)  | ![Nueva solicitud](mvp/empleado-nueva-solicitud.png) | ![Detalle](mvp/empleado-detalle.png)      |

Más capturas en [`docs/mvp/`](mvp): empleados, usuarios de la empresa, avisos y "mis solicitudes".

---

## 4. Recorrido de la demo

El paso a paso completo está en **[guion-demo.md](guion-demo.md)**: cuántas pantallas abrir, con qué
usuario va cada una, qué decir y qué debe cambiar solo en cada pantalla.

En resumen, con cuatro ventanas a la vista (Empleado, RRHH, Tesorería y Finanzas), una solicitud
recorre todo el proceso. El empleado la crea y la envía, RRHH la aprueba, Tesorería confirma el
pago y Finanzas ve el dashboard. Cada cambio aparece solo en las demás ventanas en unos 5 segundos.

---

## 5. Cómo está conectado todo

```mermaid
flowchart LR
    dev[Integrante<br/>rama feature/…] -- Pull Request<br/>+ CI en verde --> develop[(GitHub<br/>develop)]
    develop -- PR de entrega<br/>solo Mario --> main[(GitHub<br/>main · v1.0)]
    main -- despliegue automático --> render[Render<br/>servicio web «alfa»<br/>Docker: Dockerfile.render]
    subgraph render_box [Un solo contenedor en Render]
      api[API Express<br/>/api] --- web[Aplicación web React<br/>/]
      api --- worker[Worker de correos<br/>pg-boss]
    end
    render --> render_box
    api -- red interna --> db[(PostgreSQL 17<br/>alfa-db)]
    worker -- cola «correos» --> db
    navegador[Usuario<br/>navegador o celular] -- HTTPS --> render
```

### Paso a paso: de un commit a producción

1. Cada integrante trabaja en su rama y abre un **Pull Request a `develop`**.
2. **GitHub Actions** corre el CI en cada PR: lint, tipos, unas 870 pruebas del backend y 180 del
   frontend, el build y Docker Compose. Si algo falla, el PR no se puede fusionar.
3. Con una aprobación y el CI en verde, el PR entra a `develop` (squash).
4. Al cerrar una entrega, Mario abre un PR de **`develop` a `main`** y lo fusiona (solo él puede).
   Se etiqueta la versión (`v1.0`).
5. **Render vigila la rama `main`.** Cada vez que cambia, construye la imagen de
   [`Dockerfile.render`](../Dockerfile.render) y la pone en línea sola (unos 3 minutos). No hay que
   hacer nada a mano.
6. Al arrancar, el contenedor **aplica las migraciones pendientes** de la base de datos y luego
   levanta la API, la web y el worker.

### Qué hay dentro del contenedor de producción

En el plan gratuito, Render permite **un** servicio web y no permite procesos de fondo. Por eso todo
va junto en una imagen:

| Pieza             | Qué hace                                                                 | Variable que lo activa      |
| ----------------- | ------------------------------------------------------------------------ | --------------------------- |
| API (Express)     | Todas las rutas `/api/...` (reglas de negocio, roles, auditoría)         | —                           |
| Aplicación web    | La interfaz React compilada, servida por la misma API en `/`             | `WEB_DIR=/app/web`          |
| Worker de correos | Toma los correos de la cola y los envía con hasta 3 reintentos           | `WORKER_EN_PROCESO=true`    |
| Soportes cifrados | Presupuestos y planillas, cifrados con AES-256-GCM, guardados en la base | `ALMACEN_SOPORTES=postgres` |

En tu computadora, Docker Compose sigue separando todo en contenedores: `api`, `web`, `worker`,
`db` y `mailpit`; los soportes van a PostgreSQL, igual que en Render. Ver el [README](../README.md#empezar).

### Variables de entorno en Render (panel → _Environment_)

| Variable                                               | Para qué                                                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                         | Conexión **interna** a `alfa-db`                                                                       |
| `JWT_SECRET`                                           | Firma de las sesiones (aleatoria, 64 caracteres)                                                       |
| `SOPORTES_CLAVE`                                       | Clave AES-256 de los soportes (aleatoria). **No cambiarla**: los soportes guardados no se podrían leer |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USUARIO`, `SMTP_CLAVE` | Servidor de correo (ver sección 7)                                                                     |

Las variables `NODE_ENV`, `WEB_DIR`, `WORKER_EN_PROCESO` y `ALMACEN_SOPORTES` ya vienen fijas en la imagen.

---

## 6. La aplicación se actualiza en tiempo real

Cada pantalla vuelve a pedir sus datos **cada 5 segundos** mientras está a la vista, y **al instante**
cuando vuelves a la pestaña ([`useLatido`](../frontend/src/shared/hooks/useLatido.ts)). Con la pestaña oculta no
consulta, así que no gasta. Lo que hace otro usuario aparece solo, sin recargar:

| Si…                               | …lo ve sin recargar                        | Medido en producción |
| --------------------------------- | ------------------------------------------ | -------------------- |
| Un empleado envía una solicitud   | RRHH, en su bandeja "Por revisar"          | 2,8 s                |
| RRHH aprueba                      | El empleado, en el detalle de su solicitud | 4,8 s                |
| Tesorería confirma el pago        | Finanzas, en el dashboard                  | 5,0 s                |
| RRHH registra o edita un empleado | La lista de empleados y el saldo           | ≤ 5 s                |
| Llega un aviso nuevo              | La bandeja de avisos                       | ≤ 5 s                |

En el servidor también es inmediato: los avisos se crean en la misma operación que los origina
(eventos de CU-01 → CU-04), y el dashboard lee los datos en vivo de la base.

---

## 7. Avisos y correos

- **Avisos en la aplicación (bandeja): funcionan en producción.** Cada evento crea un aviso por
  destinatario: solicitud nueva → RRHH; aprobada → Tesorería, Finanzas y el empleado; pagada →
  Finanzas y el empleado; rechazada → el empleado, con el motivo.
- **Correos: en producción no salen, por una limitación de Render.** El plan gratuito **bloquea
  la salida por los puertos de correo** (25, 465 y 587). El código está bien: en la computadora
  los correos salen (se verificó contra un SMTP de pruebas), y el worker los reintenta 3 veces. Al
  agotar los reintentos los marca `FALLIDO` sin afectar nada, como pide RNF-10: el aviso sigue en
  la bandeja.
- **Para ver los correos en la demo:** usa Docker Compose en local (`docker compose up`) y abre
  **Mailpit** en http://localhost:8025.
- **Para activarlos en producción** basta con un servidor de correo que acepte el puerto **2525**,
  por ejemplo un buzón de pruebas gratuito de Mailtrap. Se cambian `SMTP_HOST`, `SMTP_PORT=2525`,
  `SMTP_USUARIO` y `SMTP_CLAVE` en Render, sin tocar código.

---

## 8. Qué se verificó (7 de octubre de 2026)

| Verificación                                                                                                                                           | Resultado                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| Pruebas automáticas del backend (Jest + PostgreSQL)                                                                                                    | 870 de 870                          |
| Pruebas automáticas del frontend (Vitest)                                                                                                              | 181 de 181                          |
| Recorrido por la API **en producción**, con los 6 roles y las 2 empresas                                                                               | 40 de 40                            |
| Recorrido en un **navegador real en producción**: todas las pantallas de cada rol, el empleado en un celular de 390 px y el tiempo real entre usuarios | 25 de 25, sin errores de JavaScript |
| La imagen `Dockerfile.render` compila y arranca: migraciones, web y worker                                                                             | ✅                                  |

El recorrido por la API cubrió:

- RRHH registra, modifica y desactiva un empleado, y el saldo del empleado nuevo se calcula solo;
- un empleado crea, adjunta y envía una solicitud;
- RRHH descarga el presupuesto (íntegro y descifrado), aprueba y Tesorería paga;
- el dashboard cambia al instante;
- cada área recibe sus avisos;
- los permisos por rol se cumplen (403);
- el aislamiento entre empresas se cumple (404).

---

## 9. Límites del plan gratuito (y qué hacer)

| Límite                                               | Qué significa                                   | Qué hacer                                                                         |
| ---------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| El servidor se duerme tras 15 min sin visitas        | La primera visita tarda ~50 s                   | Abrirla un par de minutos antes de presentar                                      |
| La base gratuita **vence el 6 de noviembre de 2026** | Render la borra después de ese día              | Después de la segunda entrega (3 de noviembre): crear otra o pasar a un plan pago |
| Sin puertos de correo                                | Los correos se reintentan y quedan `FALLIDO`    | Ver la sección 7                                                                  |
| 512 MB de memoria y CPU compartida                   | Para la demo sobra; no es para pruebas de carga | Las pruebas de carga (k6) se corren en local                                      |

---

## 10. Si algo no funciona

| Síntoma                                     | Causa probable y solución                                                                                                                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La página tarda casi un minuto en abrir     | El servidor estaba dormido. Esperar; luego responde normal.                                                                                                                                                |
| "Correo o contraseña inválidos"             | Revisar el correo de la tabla de la sección 2; la clave es `Alfa2026!`, con mayúscula y signo de exclamación.                                                                                              |
| Un empleado no puede crear solicitudes      | Tiene saldo 0 o está desactivado. Probar con otro de la tabla.                                                                                                                                             |
| No aparece algo que hizo otro usuario       | Esperar 5 segundos con la pestaña a la vista, o cambiar de pestaña y volver.                                                                                                                               |
| Un despliegue falló                         | Panel de Render → _Events_ / _Logs_. Si el CI de GitHub estaba en verde, casi siempre es una variable de entorno.                                                                                          |
| Hay que volver a cargar los datos de prueba | Permitir la IP propia en _Networking_ de `alfa-db`, y correr `DATABASE_URL=<URL externa>?sslmode=require npm run datos:demo` sobre una base vacía (ver [README](../README.md#opción-b--desarrollo-local)). |

---

## 11. Visión general del repositorio

```
ALFA/
├── README.md                  ← portada del repositorio: cómo correrlo y comandos
├── CONTRIBUTING.md            ← ramas, PR, hotfix y reglas para no tener conflictos
├── Dockerfile.render          ← imagen única de producción (Render)
├── docker-compose.yml         ← entorno local completo
├── backend/                   ← API Express + TypeScript
│   ├── src/modules/           ← cada módulo con rutas/, servicios/, datos/, dominio/ y pruebas/
│   │   ├── solicitudes/       ← CU-01: planilla, soportes, decisión, pago
│   │   ├── empresas/          ← CU-02: empresas, usuarios, roles, ingreso, auditoría
│   │   ├── empleados/         ← CU-03: empleados, garantía y saldo
│   │   └── notificaciones/    ← CU-04: avisos, correos y dashboard
│   ├── db/migrations/         ← 001 (modelo) y 002 (contenido de los soportes)
│   └── tests/                 ← pruebas de toda la aplicación (las de cada módulo, en su pruebas/)
├── frontend/                  ← React + Vite
│   ├── src/shared/            ← cliente de la API, barra lateral, acceso, logo y navegación por rol
│   ├── src/modules/<módulo>/  ← api.ts y pantallas de cada módulo
│   └── src/estilos.css        ← sistema de diseño (Inter, colores, botones, tablas)
├── shared/                    ← tipos y reglas comunes (estados, roles, montos)
└── docs/
    ├── MVP.md                 ← esta guía
    ├── guion-demo.md          ← guion paso a paso para presentar el MVP
    ├── proyecto-alfa.md       ← requisitos, arquitectura y plan (contenido de los Word)
    ├── modulos/               ← documentación de CU-01 a CU-04
    ├── brief-agil/            ← cómo se hizo el Brief y guía de estudio
    ├── sprints/               ← sprint 0 y sprint 1 (MVP)
    └── mvp/                   ← capturas de esta guía
```

**Quién hizo qué en el MVP:**

| Integrante       | Aporte                                                                          |
| ---------------- | ------------------------------------------------------------------------------- |
| Mario Sánchez    | CU-01, la integración, el despliegue, el tiempo real y el diseño de la interfaz |
| Marcel Garavito  | CU-02, más CU-03 y CU-04 (#44 a #48)                                            |
| Miguel Goncalves | Pruebas de la API de empleados (#49)                                            |
| José Berroterán  | Pruebas del dashboard (#49)                                                     |

Detalle en el [sprint 1](sprints/sprint-1-mvp.md).
