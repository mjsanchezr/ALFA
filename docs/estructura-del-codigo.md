# Estructura del código

ALFA es un monolito modular: un módulo por épica (solicitudes, empresas, empleados y
notificaciones), con la **misma forma en el backend y en el frontend**. Si sabes dónde está algo
en un módulo, sabes dónde está en los otros tres.

## Backend (`backend/src/`)

```text
backend/src/
  app.ts, server.ts, worker.ts      Arranque de la API y del worker
  dependencias.ts                   Qué implementación usa cada contrato
  config/env.ts                     Configuración (variables de entorno)
  shared/                           Lo común a todos los módulos
    db/  http/  middleware/  correo/  eventos/  fechas/  mocks/
    pruebas/                        Pruebas de lo común
  modules/<modulo>/
    index.ts                        Lo único que el módulo ofrece a los demás
    contrato.ts                     La interfaz que usan los otros módulos
    contexto.ts                     Lo que reciben sus rutas y servicios
    mock.ts                         Implementación falsa del contrato, para pruebas
    README.md                       Responsable, alcance y archivos del módulo
    rutas/                          HTTP: routers de Express y validación con zod
    servicios/                      Clases con la lógica: una por entidad o caso de uso
    datos/                          SQL: columnas, conversión de filas y consultas compartidas
    dominio/                        Reglas puras (cálculos, montos, mensajes), sin BD ni HTTP
    pruebas/                        Pruebas del módulo
```

Ejemplo, CU-02 Empresas:

| Carpeta      | Archivos                                                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rutas/`     | `rutas-empresas.ts`                                                                                                                                       |
| `servicios/` | `servicio-empresas-pg.ts`, `servicio-gestion-empresas.ts`, `servicio-usuarios.ts`, `servicio-autenticacion.ts`, `servicio-consentimiento.ts`, `correo.ts` |
| `datos/`     | `filas.ts`, `auditoria.ts`, `duplicados.ts`                                                                                                               |
| `dominio/`   | `claves.ts`                                                                                                                                               |
| `pruebas/`   | `empresas.integracion.test.ts`, `usuarios.integracion.test.ts`, `autenticacion.integracion.test.ts`, …                                                    |

### Reglas

- **Una clase por entidad, con todos sus métodos.** Lo que hace el sistema con los usuarios está
  en `ServicioUsuarios`; con los empleados, en `ServicioGestionEmpleados`. No hay funciones
  sueltas que en realidad son métodos de una clase.
- **El archivo se llama como su clase o su contenido** (`ServicioUsuarios` está en
  `servicios/servicio-usuarios.ts`).
- **`servicio-<modulo>-pg.ts` es la fachada del módulo:** implementa `contrato.ts` sobre
  PostgreSQL y es lo que reciben los demás módulos por `deps.<modulo>`. Las demás clases de
  `servicios/` atienden las rutas del propio módulo.
- **Nada se repite.** Lo que usan varios módulos vive una sola vez en `shared/`: transacciones
  (`db/transaccion.ts`), ids de la URL (`http/ids.ts`) y la fecha de hoy en Caracas
  (`fechas/zona-caracas.ts`).
- **Límites entre módulos:** un módulo solo importa de otro su `index.ts` o su `contrato.ts`.
  ESLint lo hace cumplir (`no-restricted-imports`).

### Pruebas

- Cada módulo tiene las suyas en `pruebas/`. Las que usan PostgreSQL terminan en
  `.integracion.test.ts` y corren cuando existe `DATABASE_URL` (siempre en el CI).
- `backend/tests/` guarda las pruebas de toda la aplicación (salud, OpenAPI, despliegue, modelo
  de datos, mocks) y los ayudantes que usan varios módulos (`ayudantes.ts`, `ayudantes-bd.ts` y
  `ayudantes-solicitudes.ts`).
- El build (`tsconfig.build.json`) excluye las carpetas `pruebas/`.

## Frontend (`frontend/src/`)

```text
frontend/src/
  App.tsx, main.tsx, estilos.css    Rutas, arranque y sistema de diseño
  shared/
    api/cliente.ts                  Llamadas a la API con el token
    componentes/                    Layout, LayoutAcceso, Logo, RutaProtegida, navegacion.ts
    hooks/useLatido.ts              Tiempo real
    paginas/NoEncontrado.tsx
    pruebas/
  modules/<modulo>/
    api.ts                          Todas las llamadas del módulo a la API
    paginas/                        Pantallas
    pruebas/                        Pruebas de las pantallas
    <modulo>.css                    Estilos propios del módulo
    *.ts                            Utilidades del módulo (formato, validación, useSesion)
```

## Dónde va cada cosa nueva

| Quiero agregar…                        | Va en                                                            |
| -------------------------------------- | ---------------------------------------------------------------- |
| Un endpoint                            | `backend/src/modules/<modulo>/rutas/`                            |
| Una operación sobre una entidad        | Un método de su clase en `servicios/`                            |
| Una consulta SQL que usan dos clases   | `datos/`                                                         |
| Un cálculo o una regla de negocio      | `dominio/` (con su prueba unitaria en `pruebas/`)                |
| Algo que necesitan otros módulos       | `contrato.ts` + la fachada `servicio-<modulo>-pg.ts` + `mock.ts` |
| Una pantalla                           | `frontend/src/modules/<modulo>/paginas/` y su ruta en `App.tsx`  |
| Una llamada a la API desde el frontend | `frontend/src/modules/<modulo>/api.ts`                           |
