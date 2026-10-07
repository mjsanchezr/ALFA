<div align="center">

<img src="frontend/public/favicon.svg" alt="Logo de ALFA" width="96" height="96" />

# ALFA

**Adelanto de Liquidez Fácil y Anticipado**

_Tus anticipos de ley, sin correos, sin papeles perdidos y sin esperar semanas._

[![CI develop](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml?query=branch%3Adevelop)
[![CI main](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml?query=branch%3Amain)
![Versión](https://img.shields.io/badge/versi%C3%B3n-v1.0%20MVP-3347d6)
[![Producción](https://img.shields.io/badge/producci%C3%B3n-Render-1fbfa6)](https://alfa-oocs.onrender.com)

[**Abrir la aplicación**](https://alfa-oocs.onrender.com) ·
[Guía del MVP](docs/MVP.md) ·
[Guion de la demo](docs/guion-demo.md) ·
[Guía del proyecto](docs/proyecto-alfa.md) ·
[Cómo contribuir](CONTRIBUTING.md)

</div>

---

ALFA es una plataforma web para gestionar los anticipos laborales a los que un trabajador en
Venezuela ya tiene derecho, empezando por el anticipo de hasta el **75 % de la garantía de
prestaciones sociales** (Art. 144 LOTTT).

El empleado solicita su anticipo con una planilla digital. ALFA valida la causal, los soportes y
el monto disponible, lleva la solicitud por la aprobación de RRHH y avisa a cada área cuando le
toca actuar. **ALFA no mueve dinero:** emite una instrucción de pago que la empresa ejecuta por su
contabilidad o su fideicomiso, y registra la confirmación.

Proyecto de **Ingeniería de Software — Universidad Católica Andrés Bello (UCAB)**, 2026 · Equipo 1.

## Pruébalo ahora

1. Abre **https://alfa-oocs.onrender.com**. La primera visita puede tardar unos 50 segundos: el
   plan gratuito duerme el servidor cuando nadie lo usa.
2. Entra con un usuario de prueba. Todos usan la clave **`Alfa2026!`**:

   | Rol                   | Correo                                            |
   | --------------------- | ------------------------------------------------- |
   | Administrador de RRHH | `rrhh@industrias-demo.demo`                       |
   | Empleado              | `marisol.briones.altamirano@industrias-demo.demo` |
   | Tesorería             | `tesoreria@industrias-demo.demo`                  |
   | Finanzas              | `finanzas@industrias-demo.demo`                   |
   | Plataforma            | `admin@alfa.demo`                                 |

3. Abre a otro usuario en otra pestaña: lo que hace uno aparece solo en la pantalla del otro en
   unos 5 segundos.

La lista completa de usuarios (también los de la pyme) está en la [guía del MVP](docs/MVP.md), y el
recorrido para presentarlo, paso a paso, en el [guion de la demo](docs/guion-demo.md).

## Qué hace el MVP

| Módulo                   | Qué incluye                                                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CU-01 Solicitudes**    | Planilla digital, monto aprobable antes de enviar, soportes cifrados, validación automática, aprobación de RRHH, instrucción y confirmación de pago, historial |
| **CU-02 Empresas**       | Ingreso con correo y contraseña, empresas grandes y pymes, tipos de anticipo, usuarios y roles, consentimiento de datos, auditoría                             |
| **CU-03 Empleados**      | Registro, edición y desactivación; cálculo exacto de la garantía y del saldo disponible                                                                        |
| **CU-04 Notificaciones** | Bandeja de avisos por rol, correos con reintentos, dashboard por estado y tipo                                                                                 |
| **Toda la aplicación**   | Actualización en tiempo real cada 5 s, barra lateral por rol, responsive desde 360 px, aislamiento entre empresas                                              |

## Equipo

| Integrante       | Módulo (épica)                                   | Rol           |
| ---------------- | ------------------------------------------------ | ------------- |
| Mario Sánchez    | CU-01 Gestión de solicitudes de anticipo         | Product Owner |
| Marcel Garavito  | CU-02 Gestión de empresas (+ seguridad)          | Desarrollo    |
| Miguel Goncalves | CU-03 Gestión de empleados (+ cálculo de saldos) | Desarrollo    |
| José Berroterán  | CU-04 Gestión de notificaciones (+ reportes)     | Desarrollo    |

El rol de Scrum Master rota por fase.

## Stack

| Capa             | Tecnología                                                                  |
| ---------------- | --------------------------------------------------------------------------- |
| Frontend         | React 19 + Vite + TypeScript; tipografía Inter e íconos lucide              |
| Backend          | Node.js 24 + Express 5 + TypeScript — monolito modular, un módulo por épica |
| Base de datos    | PostgreSQL 17                                                               |
| Cola de trabajos | pg-boss sobre PostgreSQL (worker de notificaciones)                         |
| Documentos       | Almacén de objetos S3 (MinIO en local), cifrado en reposo                   |
| Autenticación    | JWT con roles                                                               |
| Pruebas          | Jest + Supertest (backend), Vitest + Testing Library (frontend), k6 (carga) |
| Contratos        | OpenAPI 3.1 + mock con Prism                                                |
| Entorno y CI     | Docker Compose + GitHub Actions; producción en Render (`Dockerfile.render`) |

## Empezar

### Opción A — Todo con Docker (un solo comando)

Requiere [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
docker compose up --build
docker compose run --rm api node dist/scripts/generar-datos.js --perfil demo   # datos de prueba
```

| Servicio            | URL                                                         |
| ------------------- | ----------------------------------------------------------- |
| Aplicación web      | http://localhost:8080                                       |
| API                 | http://localhost:3000/api                                   |
| Documentación API   | http://localhost:3000/api/docs                              |
| Mock de la API      | http://localhost:4010                                       |
| Correos de prueba   | http://localhost:8025 (Mailpit)                             |
| Consola de soportes | http://localhost:9001 (MinIO: `alfa` / `alfa-minio-secret`) |

Todos los usuarios de demostración tienen la clave `Alfa2026!`; el generador imprime la lista
(por ejemplo `rrhh@industrias-demo.demo` o `admin@alfa.demo`).

### Opción B — Desarrollo local

Requiere Node.js 24 (`nvm use`) y PostgreSQL (puedes levantar solo la base con
`docker compose up db`).

```bash
npm install                   # instala todo y compila shared/
cp backend/.env.example backend/.env
npm run db:migrate            # crea el modelo de datos
npm run datos:demo            # 2 empresas, 65 empleados, solicitudes en todos los estados
npm run dev:api               # API en http://localhost:3000/api
npm run dev:web               # web en http://localhost:5173
```

### Trabajar contra el mock (sin esperar a otros módulos)

```bash
npm run mock                     # mock de la API en http://localhost:4010
npm run dev:mock -w frontend     # frontend usando el mock
```

## Comandos

| Comando                     | Qué hace                                                   |
| --------------------------- | ---------------------------------------------------------- |
| `npm test`                  | Todas las pruebas (backend y frontend)                     |
| `npm run test:coverage`     | Pruebas con cobertura                                      |
| `npm run lint`              | ESLint en todo el monorepo                                 |
| `npm run typecheck`         | Verificación de tipos                                      |
| `npm run format`            | Formatea todo con Prettier                                 |
| `npm run build`             | Compila shared, backend y frontend                         |
| `npm run db:migrate`        | Aplica las migraciones pendientes                          |
| `npm run datos:demo`        | Datos simulados para demostraciones                        |
| `npm run datos:carga`       | 5.000 empleados y 50.000 solicitudes para pruebas de carga |
| `npm run mock`              | Mock de la API desde `docs/api/openapi.yaml`               |
| `k6 run tests/carga/api.js` | Prueba de humo; `-e PERFIL=carga` para 200 usuarios        |

## Estructura

```
ALFA/
├── backend/
│   ├── src/
│   │   ├── modules/            # un módulo por épica: rutas, contrato, servicio y mock
│   │   │   ├── solicitudes/    # CU-01 · Mario Sánchez
│   │   │   ├── empresas/       # CU-02 · Marcel Garavito
│   │   │   ├── empleados/      # CU-03 · Miguel Goncalves
│   │   │   └── notificaciones/ # CU-04 · José Berroterán
│   │   ├── shared/             # middleware JWT/roles, errores, paginación, bus de eventos, mocks
│   │   ├── app.ts              # arma la API
│   │   ├── dependencias.ts     # decide qué implementación (real o mock) usa cada contrato
│   │   ├── server.ts           # arranque de la API (y del worker en producción)
│   │   ├── worker.ts           # worker de correos en su propio contenedor (Docker Compose)
│   │   └── worker-correos.ts   # el worker de correos (pg-boss), usado por los dos
│   ├── db/migrations/          # 001 = modelo (congelado en el Sprint 0), 002 = contenido de soportes
│   ├── scripts/                # migrador y generador de datos simulados
│   └── tests/                  # unitarias e integración
├── frontend/
│   ├── public/favicon.svg      # logo de ALFA
│   └── src/
│       ├── components/         # barra lateral, acceso, logo y navegación por rol
│       ├── hooks/useLatido.ts  # actualización en tiempo real
│       ├── pages/<modulo>/     # pantallas de cada módulo
│       └── estilos.css         # sistema de diseño
├── shared/                     # tipos y constantes de dominio compartidos
├── docs/
│   ├── MVP.md                  # guía del MVP en producción: usuarios, enlaces y cómo se conecta todo
│   ├── guion-demo.md           # guion paso a paso para presentar el MVP
│   ├── mvp/                    # capturas de la aplicación en producción
│   ├── proyecto-alfa.md        # guía del proyecto (contenido de los documentos del curso)
│   ├── api/openapi.yaml        # contratos entre módulos
│   ├── modelo-de-datos.md      # diagrama ER y máquina de estados
│   ├── guia-de-desarrollo.md   # cómo agregar funcionalidad
│   ├── modulos/                # documentación de cada módulo (CU-01 a CU-04)
│   ├── brief-agil/             # cómo se elaboró el Brief Ágil y guía de estudio
│   ├── diagramas/              # diagrama de casos de uso
│   └── sprints/                # sprint 0 y sprint 1 (MVP): historias, estado y decisiones
├── tests/carga/                # scripts de k6
├── docker-compose.yml          # entorno local completo
├── Dockerfile.render           # imagen única de producción (Render)
└── CONTRIBUTING.md             # ramas, PR, hotfix y reglas para evitar conflictos
```

## Documentación

**Para usar y presentar**

- [Guía del MVP](docs/MVP.md): usuarios por rol, qué hay en cada pantalla, cómo se conectan GitHub, Render y la base de datos, y qué hacer si algo falla.
- [Guion de la demo](docs/guion-demo.md): cuántas pantallas abrir, con qué usuario va cada una, qué decir y qué debe cambiar solo en cada paso.

**Para entender el proyecto**

- [Guía del proyecto](docs/proyecto-alfa.md): el Brief, la Especificación de Requisitos y el Documento de Arquitectura en un solo lugar.
- [Elaboración del Brief y guía de estudio](docs/brief-agil/elaboracion-del-brief.md): cómo se hizo cada sección y cómo defenderla.
- [Modelo de datos y máquina de estados](docs/modelo-de-datos.md).
- [Contrato de la API (OpenAPI)](docs/api/openapi.yaml), también en https://alfa-oocs.onrender.com/api/docs.

**Para programar**

- [Guía de contribución](CONTRIBUTING.md): ramas, PR, hotfix, sincronización de `main` y `develop`. **Léela antes de tu primer PR.**
- [Guía de desarrollo](docs/guia-de-desarrollo.md): arquitectura, cómo agregar funcionalidad, frontend y producción.
- Módulos: [CU-01 Solicitudes](docs/modulos/cu-01-solicitudes.md) · [CU-02 Empresas](docs/modulos/cu-02-empresas.md) · [CU-03 Empleados](docs/modulos/cu-03-empleados.md) · [CU-04 Notificaciones](docs/modulos/cu-04-notificaciones.md).
- Sprints: [Sprint 0](docs/sprints/sprint-0.md) · [Sprint 1 — MVP](docs/sprints/sprint-1-mvp.md).

## Plan de entregas

A pedido de la profesora, el MVP se entrega en **dos semanas** (sprint 1). Según el plan de
evaluación, la segunda entrega es el **3 de noviembre (semana 8)**; las entregas tercera a quinta
se planificarán más adelante. Detalle en la [guía del proyecto](docs/proyecto-alfa.md#82-cronograma).

| Versión            | Fecha (semana)                 | Contenido                                                                                                                                       |
| ------------------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| v1.0 — MVP         | **6 de octubre de 2026** (4)   | Anticipo de prestaciones de punta a punta: empresas, empleados con saldo, solicitud validada, aprobación, confirmación de pago y notificaciones |
| v2.0 — Iteración 2 | **3 de noviembre de 2026** (8) | Jornada extendida, importación CSV y recálculo de saldos, aprobadores y destinatarios por empresa, reportes exportables y consulta de auditoría |
| Siguientes         | Semanas 9 a 14 (por definir)   | Viáticos, recordatorios, 2FA, pruebas de carga y de seguridad, pruebas de usabilidad y documentación final                                      |

### Estado: MVP entregado (v1.0)

Los cuatro módulos funcionan sobre PostgreSQL, `main` tiene la versión `v1.0` y está publicada en
Render. `develop` está al día con `main`.

| Módulo               | Estado                                                                          |
| -------------------- | ------------------------------------------------------------------------------- |
| CU-01 Solicitudes    | ✅ #28, #29, #37                                                                |
| CU-02 Empresas       | ✅ #16 a #19                                                                    |
| CU-03 Empleados      | ✅ #44, #48 (Marcel), con pruebas de Miguel (#49)                               |
| CU-04 Notificaciones | ✅ #45, #46, #47 (Marcel), con pruebas de José (#49)                            |
| Transversal          | ✅ Tiempo real y despliegue (#50), entrega (#51), rediseño de la interfaz (#54) |

El detalle de cada historia está en el [sprint 1](docs/sprints/sprint-1-mvp.md).
