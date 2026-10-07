# ALFA — Adelanto de Liquidez Fácil y Anticipado

[![CI](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/mjsanchezr/ALFA/actions/workflows/ci.yml)

Plataforma web para gestionar los anticipos laborales a los que un trabajador en Venezuela ya
tiene derecho, empezando por el anticipo de hasta el 75% de la garantía de prestaciones
sociales (Art. 144 LOTTT).

> _Tus anticipos de ley, sin correos, sin papeles perdidos y sin esperar semanas._

El empleado solicita su anticipo con una planilla digital; ALFA valida la causal, los soportes
y el monto disponible, lleva la solicitud por la aprobación de RRHH y avisa a cada área cuando le
toca actuar. **ALFA no mueve dinero:** emite una instrucción de pago que la empresa ejecuta por
su contabilidad o su fideicomiso, y registra la confirmación.

Proyecto de **Ingeniería de Software — Universidad Católica Andrés Bello (UCAB)**, 2026.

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
| Frontend         | React 19 + Vite + TypeScript (responsive)                                   |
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
│   │   ├── server.ts           # arranque de la API
│   │   └── worker.ts           # worker de correos (pg-boss)
│   ├── db/migrations/          # modelo de datos (001 = congelado en el Sprint 0)
│   ├── scripts/                # migrador y generador de datos simulados
│   └── tests/                  # unitarias e integración
├── frontend/                   # aplicación React
├── shared/                     # tipos y constantes de dominio compartidos
├── docs/
│   ├── proyecto-alfa.md        # guía del proyecto (contenido de los documentos del curso)
│   ├── api/openapi.yaml        # contratos entre módulos
│   ├── modelo-de-datos.md      # diagrama ER y máquina de estados
│   ├── guia-de-desarrollo.md   # cómo agregar funcionalidad
│   ├── modulos/                # documentación de cada módulo (CU-01 a CU-04)
│   ├── brief-agil/             # cómo se elaboró el Brief Ágil y guía de estudio
│   ├── diagramas/              # diagrama de casos de uso
│   └── sprints/                # sprint 0 y sprint 1 (MVP): historias, estado y decisiones
├── tests/carga/                # scripts de k6
├── docker-compose.yml
└── CONTRIBUTING.md             # ramas, PR y reglas para evitar conflictos
```

## Documentación

- **[MVP: cómo usar y probar la aplicación en producción](MVP.md)** — usuarios por rol, enlaces y cómo está todo conectado
- [Guía del proyecto](docs/proyecto-alfa.md) — el contenido del Brief, la Especificación de Requisitos y el Documento de Arquitectura en un solo lugar
- [Elaboración del Brief y guía de estudio](docs/brief-agil/elaboracion-del-brief.md) — cómo se hizo cada sección del Brief (Equipo 1) y cómo defenderlo
- [Guía de contribución y reglas para evitar conflictos](CONTRIBUTING.md) — **léela antes de tu primer PR**
- [Guía de desarrollo](docs/guia-de-desarrollo.md)
- Documentación de cada módulo: [CU-01 Solicitudes](docs/modulos/cu-01-solicitudes.md), [CU-02 Empresas + seguridad](docs/modulos/cu-02-empresas.md), [CU-03 Empleados](docs/modulos/cu-03-empleados.md) y [CU-04 Notificaciones](docs/modulos/cu-04-notificaciones.md)
- [Sprint 1 — MVP: historias y estado](docs/sprints/sprint-1-mvp.md) — qué está en `develop` y qué falta para la demo
- [Modelo de datos y máquina de estados](docs/modelo-de-datos.md)
- [Contrato de la API (OpenAPI)](docs/api/openapi.yaml) — también en http://localhost:3000/api/docs
- [Sprint 0: entregables y decisiones](docs/sprints/sprint-0.md)

## Plan de entregas

A pedido de la profesora, el MVP se entrega en **dos semanas** (sprint 1). Según el plan de
evaluación, la segunda entrega es el **3 de noviembre (semana 8)**; las entregas tercera a quinta
se planificarán más adelante. Detalle en la [guía del proyecto](docs/proyecto-alfa.md#82-cronograma).

| Versión            | Fecha (semana)                 | Contenido                                                                                                                                       |
| ------------------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| v1.0 — MVP         | **6 de octubre de 2026** (4)   | Anticipo de prestaciones de punta a punta: empresas, empleados con saldo, solicitud validada, aprobación, confirmación de pago y notificaciones |
| v2.0 — Iteración 2 | **3 de noviembre de 2026** (8) | Jornada extendida, importación CSV y recálculo de saldos, aprobadores y destinatarios por empresa, reportes exportables y consulta de auditoría |
| Siguientes         | Semanas 9 a 14 (por definir)   | Viáticos, recordatorios, 2FA, pruebas de carga y de seguridad, pruebas de usabilidad y documentación final                                      |

### Estado al 7 de octubre de 2026: MVP entregado (v1.0)

Los cuatro módulos funcionan sobre PostgreSQL, `main` tiene la versión `v1.0` y la aplicación está
publicada en Render. **Cómo entrar con cada rol, qué ver y cómo está todo enlazado: [MVP.md](MVP.md).**

| Módulo               | Estado                                                                        |
| -------------------- | ----------------------------------------------------------------------------- |
| CU-01 Solicitudes    | ✅ #28, #29, #37                                                              |
| CU-02 Empresas       | ✅ #16 a #19                                                                  |
| CU-03 Empleados      | ✅ #44, #48 (Marcel), con pruebas de Miguel (#49)                             |
| CU-04 Notificaciones | ✅ #45, #46, #47 (Marcel), con pruebas de José (#49)                          |
| Transversal          | ✅ Tiempo real cada 5 s y despliegue en un solo servicio (#50); entrega (#51) |

El detalle de cada historia y la ruta crítica para la demo están en el
[sprint 1](docs/sprints/sprint-1-mvp.md).
