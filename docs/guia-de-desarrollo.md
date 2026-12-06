# Guía de desarrollo

Cómo está armado el backend y cómo agregar funcionalidad a tu módulo sin romper los demás.
Para el flujo de ramas y PR, ver [CONTRIBUTING.md](../CONTRIBUTING.md).

## Arquitectura en una página

ALFA es un **monolito modular** (sección 11.1): un solo backend, con un módulo por épica.

```
Navegador ── HTTPS ──▶ Web (React) ── REST/JSON + JWT ──▶ API (Express)
                                                           │  ├─ modules/solicitudes     CU-01
                                                           │  ├─ modules/empresas        CU-02
                                                           │  ├─ modules/empleados       CU-03
                                                           │  └─ modules/notificaciones  CU-04
                                                           ├──▶ PostgreSQL (datos + cola pg-boss)
                                                           └──▶ Almacén S3 (soportes cifrados)
                        Worker de notificaciones ◀── cola ──┘ ──▶ Servicio de correo
```

Cada módulo tiene:

| Archivo       | Para qué                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `rutas/`      | Endpoints HTTP del módulo, con el control por rol ya aplicado. Lo que aún no está hecho responde `501`                                |
| `contrato.ts` | **Lo que el módulo ofrece a los demás** (interfaz TypeScript). Es un contrato: cambiarlo requiere PR con revisión de los consumidores |
| `mock.ts`     | Implementación falsa del contrato, con datos fijos, para que los demás avancen sin esperarte                                          |
| `index.ts`    | Lo único que otros módulos pueden importar                                                                                            |

Los módulos se hablan de dos formas:

1. **Llamadas a contratos** — por ejemplo, CU-01 pide el saldo con
   `deps.empleados.obtenerSaldo(empresaId, empleadoId, tipoId)`.
2. **Eventos** — CU-01 publica `solicitud_aprobada` en el bus y CU-04 decide a quién avisar.
   Así Solicitudes no necesita saber quién debe enterarse de cada evento.

`backend/src/dependencias.ts` decide qué implementación usa cada contrato. Desde el MVP (v1.0) los
cuatro módulos usan su implementación real sobre PostgreSQL; los mocks quedan para las pruebas y
para trabajar sin base de datos.

## Cómo implementar tu módulo

La organización de las carpetas está en [estructura-del-codigo.md](estructura-del-codigo.md).

1. **Crea el servicio real** en tu carpeta, por ejemplo
   `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts`, con una clase que implemente tu contrato:
   ```ts
   export class ServicioEmpleadosPg implements ServicioEmpleados { … }
   ```
2. **Implementa los endpoints** en `rutas/`, reemplazando `pendiente` por tu controlador.
   Valida la entrada con `zod`: si lanza `ZodError`, el manejador común responde `400`.
   Para errores de negocio lanza `ErrorHttp` (`shared/http/errores.ts`).
3. **Filtra siempre por empresa** (RN-13): usa `empresaDelUsuario(req.usuario!)` en cada
   consulta, o `verificarMismaEmpresa(req.usuario!, empresaId)` cuando el id viene en la URL.
4. **Pagina todos los listados** con `leerPaginacion(req.query)` y `paginar(...)` (RNF-04).
5. **Cambia el mock por tu implementación** en `dependencias.ts` (una línea).
   Los demás módulos no cambian nada.
6. **Pruebas**: en la carpeta `pruebas/` de tu módulo. Las de base de datos terminan en
   `.integracion.test.ts` (corren cuando existe `DATABASE_URL`, siempre en CI).
   Cobertura mínima: 90% en cálculo y validaciones, 60% en el resto (RNF-11).

### Ejemplo: consumir otro módulo desde CU-01

```ts
import type { Dependencias } from '../../dependencias';

export async function montoAprobable(
  deps: Dependencias,
  empresaId: string,
  empleadoId: string,
  tipoId: string,
  solicitado: string,
) {
  const saldo = await deps.empleados.obtenerSaldo(empresaId, empleadoId, tipoId);
  // ... RN-04: el menor entre lo solicitado y lo disponible
}
```

Con el mock de CU-03, `IDS.empleadoConPagoPrevio` tiene 450,00 disponibles: el mismo caso de la
sección 15.1 del documento. Los IDs fijos están en `backend/src/shared/mocks/datos-fijos.ts`.

## Autenticación y roles

- Todas las rutas bajo `/api`, salvo `/salud`, `/docs` y `/auth/login|recuperar-clave|restablecer-clave`,
  exigen `Authorization: Bearer <jwt>`.
- El token lleva `sub` (usuario), `rol`, `empresaId` y `empleadoId`. Expira en 60 minutos o menos (RNF-01).
- `requerirRol('ADMIN_RRHH', ...)` limita un endpoint a ciertos roles (matriz de impacto, sección 7.1).
- Roles: `EMPLEADO`, `ADMIN_RRHH`, `TESORERIA` (Administración en pyme), `FINANZAS` (Gerencia en pyme), `ADMIN_PLATAFORMA`.

El login real (`/auth/login` con bcrypt) ya está implementado por CU-02. En las pruebas unitarias,
generan tokens con `tokenPara(rol)` (`backend/tests/ayudantes.ts`).

- **Revocación:** cada petición comprueba que el usuario y su empresa sigan activos; si alguno se
  desactivó, el token deja de servir (401) aunque no haya vencido (#62).
- **Acceso por rol del Brief v1.1:** el administrador de la plataforma solo gestiona empresas; RRHH
  consulta su empresa y sus tipos de anticipo, pero no los cambia (`PUT /empresas/{id}/tipos-anticipo`
  es solo del administrador de la plataforma).

### Límite de intentos en las rutas públicas

Login, recuperación y restablecimiento de clave tienen un límite de intentos en memoria (#62). Al
superarlo, la API responde **429** con `Retry-After`. Se configura con variables opcionales:

| Variable                 | Por defecto         | Qué controla                                                        |
| ------------------------ | ------------------- | ------------------------------------------------------------------- |
| `LIMITE_AUTH`            | activo (salvo test) | `true` o `false`; sin valor, queda activo salvo con `NODE_ENV=test` |
| `LIMITE_LOGIN_MAX`       | 10                  | Intentos de login por correo cada 15 minutos (por IP, 5 veces más)  |
| `LIMITE_RECUPERAR_MAX`   | 5                   | Pedidos de recuperar la clave por correo cada hora (por IP, 5×)     |
| `LIMITE_RESTABLECER_MAX` | 10                  | Restablecimientos de clave por IP cada 15 minutos                   |
| `TRUST_PROXY`            | 1                   | Saltos de proxy de confianza para leer la IP real (0 a 5)           |

El límite por IP usa la IP real del cliente porque la API confía en los proxies que tiene delante
(`trust proxy = TRUST_PROXY`: nginx en docker-compose y el balanceador de Render). En Render, si el
límite por IP bloquea a todos a la vez, prueba `TRUST_PROXY=2`. Si muchas personas de una empresa
salen por la misma IP y se quedan cortas, sube `LIMITE_LOGIN_MAX`.

## Base de datos

```bash
npm run db:migrate   # aplica las migraciones pendientes (idempotente)
```

- Migraciones en `backend/db/migrations/NNN_descripcion.sql`, en orden, cada una en su transacción.
- **Nunca edites una migración fusionada.** Crea la siguiente (`002_...`).
- Montos: `NUMERIC(14,2)` en la base, `string` en TypeScript y en la API. Para calcular,
  trabaja en céntimos enteros o con una librería decimal; **nunca con `number` de punto flotante**.
  En SQL, suma y convierte a texto: `sum(monto)::numeric(14,2)::text`, nunca `::float`.
- Los nombres de las tablas están **en singular** (`solicitud_anticipo`, `notificacion`,
  `empleado`) y las fechas se llaman `fecha_creacion`, `fecha_envio`… Revisa
  `001_modelo_inicial.sql` antes de escribir una consulta.
- **Fechas de calendario en hora de Venezuela** (UTC-4). Si comparas "días", usa la fecha de
  Caracas (`toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })` en TypeScript y
  `(columna AT TIME ZONE 'America/Caracas')::date` en SQL). Con UTC, entre las 8 p. m. y la
  medianoche ya es "mañana" y las pruebas fallan de noche.

## Datos simulados

```bash
npm run datos:demo                                       # 2 empresas y 65 empleados, con usuarios de todos los roles
npm run datos:carga                                      # 5.000 empleados y 50.000 solicitudes
npm run datos -w backend -- --perfil demo --solo-csv     # solo CSV de empleados (formato de RF-EML-05)
```

Todos los usuarios generados tienen la clave `Alfa2026!`. Los datos son reproducibles
(semilla fija, cambiable con `--semilla N`) y respetan las reglas de negocio: saldos coherentes
con las solicitudes pagadas y comprometidas, rechazos con motivo e instrucciones de pago
solo en solicitudes aprobadas.

> El saldo que guarda el generador es una **aproximación** para poblar la base. El cálculo
> oficial de la garantía (RN-01) es el de CU-03 (`backend/src/modules/empleados/dominio/calculo.ts`, #44):
> se aplica al registrar o modificar un empleado y al recalcular su saldo.

## Contrato de la API y mock

- El contrato está en `docs/api/openapi.yaml` y se publica en `http://localhost:3000/api/docs`.
- `npm run mock` levanta un servidor falso en `http://localhost:4010` que responde según el
  contrato (con ejemplos coherentes con los casos de la sección 15.1). Sirve las rutas **sin**
  el prefijo `/api`.
- `npm run dev:mock -w frontend` levanta el frontend apuntando al mock.
- La prueba `openapi.test.ts` falla si el contrato tiene un endpoint que el backend no expone.
- Postman: _Import → File → docs/api/openapi.yaml_ genera la colección completa.

## Pruebas

| Tipo           | Herramienta              | Dónde                                          | Comando                                     |
| -------------- | ------------------------ | ---------------------------------------------- | ------------------------------------------- |
| Unitarias API  | Jest + Supertest         | `backend/src/**/pruebas/*.test.ts`             | `npm test -w backend`                       |
| Integración BD | Jest + PostgreSQL        | `backend/src/**/pruebas/*.integracion.test.ts` | `DATABASE_URL=... npm test -w backend`      |
| Frontend       | Vitest + Testing Library | `frontend/src/**/*.test.tsx`                   | `npm test -w frontend`                      |
| Carga          | k6                       | `tests/carga/api.js`                           | `k6 run -e PERFIL=carga tests/carga/api.js` |
| Aceptación     | Casos de la sección 15.1 | se automatizan en cada módulo                  | —                                           |

Las pruebas de integración crean una base temporal propia y la eliminan al terminar.

### Pruebas de punta a punta (navegador real)

En `e2e/` hay una suite de Playwright que recorre la aplicación como una persona, con cada rol y
con los datos simulados de demostración: el trabajador pide el anticipo con su presupuesto, RRHH
lo aprueba, Tesorería lo paga, el trabajador descarga la constancia y Finanzas consulta y exporta;
además, lo que cada rol puede y no puede hacer (notificaciones de RRHH, acceso por rol, bajas con
aviso, aislamiento entre empresas).

En local, con PostgreSQL y datos de demostración (`npm run db:migrate && npm run datos:demo`):

```bash
# 1) la API sin el límite de intentos de inicio de sesión (las pruebas entran muchas veces)
LIMITE_AUTH=false npm run dev:api
# 2) la web
npm run dev:web
# 3) las pruebas (o `npm run e2e:ui` para verlas en el navegador)
npm run e2e
```

Contra otro entorno: `E2E_BASE_URL=http://localhost:8080 npm run e2e`. En el CI corre el job
**Punta a punta** sobre docker compose. Las pruebas buscan por la API un empleado con saldo y sin
solicitudes, así que se pueden repetir sin regenerar los datos.

## Antes de pedir revisión

Los errores que más se repitieron en las revisiones del sprint 1:

- [ ] La empresa sale **solo del token** (`empresaDelUsuario(req.usuario!)`), nunca de la URL,
      del body ni de `req.empresa_id` (no existe). RN-13.
- [ ] Usas los **contratos tipados** de los otros módulos (`deps.empresas`,
      `deps.solicitudes`…), no consultas sus tablas ni pruebas nombres de propiedades "por si acaso".
- [ ] Tu servicio real está **registrado en `dependencias.ts`** y tus rutas lo reciben desde
      `app.ts`. Si no, la API sigue usando el mock.
- [ ] La respuesta tiene **exactamente** la forma del esquema de `docs/api/openapi.yaml`.
- [ ] Nada de datos inventados como "respuesta de contingencia": si algo falla, responde el error.
- [ ] Las pruebas están en la carpeta `pruebas/` de tu módulo y hay al menos una de
      integración con PostgreSQL (`crearBdTemporal` de `backend/tests/ayudantes-bd.ts`).
- [ ] No agregaste dependencias ni tocaste `package-lock.json` sin avisar (no hace falta
      `dotenv`: la configuración se lee con `cargarEnv()` de `backend/src/config/env.ts`).
- [ ] En el frontend llamas a la API con `api()` (envía el token), muestras montos con
      `formatoMonto` y estados con `ETIQUETA_ESTADO`.
- [ ] Corriste `npm run lint && npm run typecheck && npm test` y tu rama está al día con `develop`.

## Frontend

### Cómo está armado

| Pieza                                      | Para qué                                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `src/App.tsx`                              | Rutas. Sin sesión todo lleva a `/ingresar`; `/` abre la pantalla principal del rol                        |
| `src/shared/componentes/LayoutAcceso.tsx`  | Pantallas sin sesión (ingresar, recuperar clave, consentimiento, 404): la marca a un lado y el formulario |
| `src/shared/componentes/Layout.tsx`        | Aplicación con sesión: barra lateral (menú deslizable en el celular), usuario y botón Salir               |
| `src/shared/componentes/navegacion.ts`     | `MENU_POR_ROL`: qué ve cada rol en la barra lateral y con qué pantalla abre (`inicioDeRol`)               |
| `src/shared/componentes/RutaProtegida.tsx` | Redirige al inicio de sesión y, después de ingresar, vuelve a donde iba                                   |
| `src/shared/componentes/Logo.tsx`          | La marca de ALFA (también en `public/favicon.svg`)                                                        |
| `src/shared/hooks/useLatido.ts`            | Tiempo real: vuelve a pedir los datos cada 5 s con la pestaña visible y al volver a ella                  |
| `src/estilos.css`                          | Sistema de diseño: colores (`--marca-*`, `--tinta-*`), botones, formularios, tablas y estados             |
| `src/modules/<modulo>/`                    | Cada módulo: `api.ts` (sus llamadas a la API), `paginas/`, `pruebas/` y sus estilos                       |

### Reglas para pantallas nuevas

- **Una pantalla nueva** va en `frontend/src/modules/<modulo>/paginas/`, su ruta en `App.tsx` (dentro de
  `RutaProtegida` si necesita sesión) y, si es parte del menú, su entrada en `MENU_POR_ROL` con
  un ícono de [lucide](https://lucide.dev/icons/).
- **Datos:** llama a la API con `api<T>(ruta)` de `src/shared/api/cliente.ts` (envía el token); los tipos
  están en `@alfa/shared`.
- **Tiempo real:** pon `const latido = useLatido()` en las dependencias del efecto que carga los
  datos. No lo uses en formularios que el usuario está llenando.
- **Componentes de diseño** (clases de `estilos.css`):
  - `.modulo` para la tarjeta de la pantalla y `.encabezado-modulo` para el título con acciones;
  - `.boton` y `.boton-secundario` para los botones, `.formulario` para los formularios;
  - `.tabla-contenedor` + `.tabla` para las tablas; con `.tabla-apilable` y `data-etiqueta` en
    cada celda, la tabla pasa a tarjetas en el celular;
  - `.estado .estado-<ESTADO>` para las etiquetas de estado y `.cifras`/`.cifra` para los montos
    destacados.
- **No uses estilos en línea ni colores sueltos:** usa las variables (`var(--marca-600)`,
  `var(--tinta-suave)`, `var(--ok)`, `var(--error)`…).
- **Responsive desde 360 px (RNF-07):** ninguna pantalla puede desplazarse en horizontal. Prueba
  en 360, 768, 1024 y 1366 px. Los textos van en español (RNF-13).
- **Accesible:** cada campo con su `<label>`, los botones de solo ícono con `aria-label` y `title`,
  y los errores con `role="alert"`.

## Producción (Render)

`main` se despliega solo en Render cada vez que cambia. Construye [`Dockerfile.render`](../Dockerfile.render):
un único contenedor con la API, la web compilada (`WEB_DIR`) y el worker de correos
(`WORKER_EN_PROCESO=true`). Los soportes cifrados van a PostgreSQL (`ALMACEN_SOPORTES=postgres`,
migración 002), porque el disco del plan gratuito se borra al reiniciar. Al arrancar se aplican
las migraciones pendientes. Los detalles, las variables de entorno y los límites del plan gratuito
están en [MVP.md](MVP.md#5-cómo-está-conectado-todo).
