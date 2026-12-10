# Mapa Rápido en VS Code — Flujo Básico de las Historias del Sprint 2

Todas las historias de usuario empiezan en el **Login** y ya tienen comentarios `// [FLUJO BÁSICO ...]` y `// [HU X SPRINT 2 ...]` escritos directamente en las líneas exactas del código para guiarte salto por salto (`PASO 1 -> PASO 2 -> PASO 3 -> PASO 4`).

## Truco rápido durante la evaluación en VS Code

1. **Abre primero siempre el Login:** `frontend/src/modules/empresas/paginas/Ingresar.tsx` (`Ctrl + P` → escribe `Ingresar.tsx`). Ahí arriba tienes el bloque con la ruta exacta a donde salta cada rol.
2. **Busca la historia que te pida la profesora con `Ctrl + Shift + F`** escribiendo su etiqueta exacta:
   - `[FLUJO BÁSICO` → Login completo (Frontend → API → Ruta `/login` → `ServicioAutenticacion` + JWT → `App.tsx` + `navegacion.ts` + `Layout.tsx`)
   - `[HU 1 SPRINT 2` → **Pagar solicitud** _(Rol: Tesorería / Administración)_ + Constancia PDF
   - `[HU 2 SPRINT 2` → **Consultar solicitudes** _(Rol: Finanzas / Gerencia, RRHH, Tesorería)_ + Totales/Tiempos + Exportar Excel
   - `[HU 3 SPRINT 2` → **Modificar notificación** _(Rol: Administrador de RRHH — en código: `comunicados`)_
   - `[HU 4 SPRINT 2` → **Eliminar notificación** _(Rol: Administrador de RRHH — en código: `comunicados`)_
   - `[HU 5 SPRINT 2` → **Modificar empleado** _(Rol: Administrador de RRHH)_ + Recálculo LOTTT
   - `[HU 6 SPRINT 2` → **Eliminar empleado** _(Rol: Administrador de RRHH)_ + Aviso previo de solicitudes en curso
   - `[HU 7 SPRINT 2` → **Modificar empresa** _(Rol: Administrador de la plataforma)_ + Tipos de anticipo
   - `[HU 8 SPRINT 2` → **Eliminar empresa** _(Rol: Administrador de la plataforma)_ + Confirmación con nombre

---

## Recorrido Común de Inicio (Login → Interfaz del Rol)

1. **Formulario de Login (Frontend):** `frontend/src/modules/empresas/paginas/Ingresar.tsx` → función `enviar(e)` llama a `iniciarSesion(email, clave)`.
2. **Cliente HTTP (Frontend):** `frontend/src/modules/empresas/api.ts` → `iniciarSesion` hace `POST /api/auth/login`.
3. **Entrada Backend y Ruta:** `backend/src/app.ts` (`api.use('/auth', ...)`) → `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`r.post('/login', ...)`).
4. **Servicio Backend + BD:** `backend/src/modules/empresas/servicios/servicio-autenticacion.ts` → `iniciarSesion` consulta `usuario` + `empresa`, valida clave con `bcrypt`, firma el `JWT` (`{ id, rol, empresaId, empleadoId }`) y audita `LOGIN`.
5. **Salto a la Interfaz según el Rol:** `Ingresar.tsx` hace `navegar('/')` → `frontend/src/App.tsx` (`InicioSegunRol`) → consulta `MENU_POR_ROL` en `frontend/src/shared/componentes/navegacion.ts` (y dibuja el menú en `frontend/src/shared/componentes/Layout.tsx`):
   - **TESORERIA** → cae en `/solicitudes` (`Solicitudes.tsx`, pestaña _"Pago instruido"_) → abre una fila y salta a `/solicitudes/:id` (`DetalleSolicitud.tsx`) para **HU 1**.
   - **FINANZAS** → cae directo en `/consultas` (`ConsultarSolicitudes.tsx`) para **HU 2**.
   - **ADMIN_RRHH** → cae en `/solicitudes` y desde el menú lateral (`Layout.tsx`) salta a:
     - `/consultas` → `ConsultarSolicitudes.tsx` (**HU 2**)
     - `/comunicados` → `NotificacionesRrhh.tsx` (**HU 3** y **HU 4**, más Crear/Consultar notificación)
     - `/empleados` → `Empleados.tsx` → `GestionEmpleados.tsx` (**HU 5** y **HU 6**)
     - `/empresas` → `Empresas.tsx` → `MiEmpresa.tsx` (Consultar empresa en solo lectura)
   - **ADMIN_PLATAFORMA** → cae directo en `/empresas` (`Empresas.tsx` → `AdministrarEmpresas.tsx`) para **HU 7** y **HU 8**.

---

## Cadena de Saltos por Historia (Flujo Básico)

| Historia (Sprint 2)               | Paso 1: Pantalla Frontend                                                                              | Paso 2: Cliente API                                                                                      | Paso 3: Ruta Backend (tras `autenticar` en `app.ts`)                                                                | Paso 4: Servicio + SQL + Auditoría                                                                            |
| :-------------------------------- | :----------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| **HU 1 · Pagar solicitud**        | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx` (`InstruccionPago`)                    | `frontend/src/modules/solicitudes/api.ts` (`confirmarPago`, `descargarConstancia`)                       | `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`POST /:id/confirmacion-pago`, `GET /:id/constancia`) | `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts` (`confirmarPago`, `constancia`)   |
| **HU 2 · Consultar solicitudes**  | `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx`                                    | `frontend/src/modules/solicitudes/api.ts` (`listarSolicitudes`, `obtenerTotales`, `exportarSolicitudes`) | `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts` (`GET /`, `GET /totales`, `GET /exportar`)             | `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts` (`listar`, `totales`, `exportar`) |
| **HU 3 · Modificar notificación** | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx` (`modificar`)                     | `frontend/src/modules/notificaciones/api.ts` (`modificarComunicado`)                                     | `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`PUT /:id`)                                        | `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts` (`modificar`)                          |
| **HU 4 · Eliminar notificación**  | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx` (`eliminar`)                      | `frontend/src/modules/notificaciones/api.ts` (`eliminarComunicado`)                                      | `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts` (`DELETE /:id`)                                     | `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts` (`eliminar`)                           |
| **HU 5 · Modificar empleado**     | `GestionEmpleados.tsx` → `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx` (`guardar`)   | `frontend/src/modules/empleados/api.ts` (`modificarEmpleado`)                                            | `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`PUT /:id`)                                               | `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts` (`modificar` + `guardarSaldo`)        |
| **HU 6 · Eliminar empleado**      | `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx` (`useSolicitudesEnCurso` + `desactivar`) | `frontend/src/modules/empleados/api.ts` (`desactivarEmpleado`)                                           | `backend/src/modules/empleados/rutas/rutas-empleados.ts` (`DELETE /:id`)                                            | `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts` (`desactivar`)                        |
| **HU 7 · Modificar empresa**      | `AdministrarEmpresas.tsx` → `DetalleEmpresa.tsx` (`guardar`) y `TiposDeAnticipo.tsx`                   | `frontend/src/modules/empresas/api.ts` (`modificarEmpresa`, `configurarTipos`)                           | `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`PUT /:id`, `PUT /:id/tipos-anticipo`)                      | `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts` (`modificar`, `configurarTipos`)        |
| **HU 8 · Eliminar empresa**       | `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx` (`PanelBaja` + `desactivar`)           | `frontend/src/modules/empresas/api.ts` (`desactivarEmpresa`)                                             | `backend/src/modules/empresas/rutas/rutas-empresas.ts` (`DELETE /:id`)                                              | `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts` (`desactivar`)                          |
