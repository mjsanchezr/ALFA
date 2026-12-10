# De la pantalla al código

Para pasar de lo que se ve en producción al archivo que lo dibuja y seguir el dato hasta la base de datos.
Las líneas de este documento y de los comentarios del código se generan juntas, así que coinciden.

## Cómo usarlo

1. Mira la dirección del navegador (por ejemplo `/solicitudes/nueva`) y búscala en la tabla de pantallas: ahí está el archivo y la línea del componente.
2. En VS Code pulsa `Cmd+P` (`Ctrl+P` en Windows), pega `ruta/del/archivo.tsx:38` y pulsa Enter. Abre el archivo en esa línea.
3. Otra forma: copia un texto de la pantalla (el título o el texto de un botón) y búscalo con `Cmd+Shift+F` (`Ctrl+Shift+F` en Windows) dentro de `frontend/src`.
4. El comentario del componente lista sus acciones (por ejemplo `guardar()`) con el código del recorrido que sigue cada una.
5. Cada función tiene encima un comentario «Secuencia» con su paso, el anterior («Antes») y el siguiente («Después»), con archivo y línea. Siguiendo «Después» se recorre el pedido completo, como en un diagrama de secuencia.
6. El comentario «Diagramas» de cada función dice en qué caja del diagrama de clases, en qué componente y, en el frontend, en qué nodo del árbol de React está.

## Códigos de búsqueda

Se buscan en todo el proyecto con `Cmd+Shift+F` (`Ctrl+Shift+F` en Windows).

- `INICIO HU`, escrito entre corchetes, lista el punto donde empieza cada una de las 16 historias.
- Cada recorrido tiene un código, por ejemplo `SOL-05` (Enviar la solicitud), y cada paso el suyo: `SOL-05.01`, `SOL-05.02`…
- Buscado entre corchetes, `SOL-05.01` lleva solo al comentario de ese paso. Ahí, «Después» dice el código, el archivo y la línea del paso siguiente. En este documento los códigos van sin corchetes para no estorbar esa búsqueda.
- Un paso que comparten muchos recorridos (por ejemplo `autenticar`) lista todos sus códigos: para seguir, se busca el mismo código con el número siguiente.
- Las historias del segundo Sprint tienen además las etiquetas `[HU 1 SPRINT 2` a `[HU 8 SPRINT 2` y el inicio de sesión `[FLUJO BÁSICO`, explicadas en `GUIA-SECUENCIAS-SPRINT2.md`.

| Historia                      | Sprint         | Empieza en                                                                                   | Tramos                                                                                                                                                                                                          |
| ----------------------------- | -------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crear solicitud (HU 1)        | primer Sprint  | `frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:40` NuevaSolicitud              | SOL-01 Guardar el borrador, SOL-02 Cambiar el monto del borrador, SOL-03 Adjuntar un soporte, SOL-04 Quitar un soporte, SOL-05 Enviar la solicitud, SOL-06 Descartar o cancelar la solicitud                    |
| Aprobar solicitud (HU 2)      | primer Sprint  | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:807` DecisionRrhh             | SOL-07 Aprobar o rechazar la solicitud, SOL-08 Descargar un soporte                                                                                                                                             |
| Pagar solicitud (HU 1)        | segundo Sprint | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895` InstruccionPago          | SOL-09 Confirmar el pago, SOL-10 Descargar la constancia del pago                                                                                                                                               |
| Consultar solicitudes (HU 2)  | segundo Sprint | `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes | SOL-11 Listar las solicitudes, SOL-12 Ver el detalle de la solicitud, SOL-13 Ver los totales con filtros, SOL-14 Exportar la consulta a Excel                                                                   |
| Crear notificación (HU 3)     | primer Sprint  | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211` NotificacionesRrhh  | NOT-01 Enviar la notificación al personal                                                                                                                                                                       |
| Consultar notificación (HU 4) | primer Sprint  | `frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76` Notificaciones           | NOT-02 Listar las notificaciones enviadas, NOT-03 Listar las notificaciones recibidas, NOT-04 Marcar la notificación como leída, NOT-05 Listar los avisos de las solicitudes, NOT-06 Marcar el aviso como leído |
| Modificar notificación (HU 3) | segundo Sprint | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211` NotificacionesRrhh  | NOT-07 Guardar los cambios de la notificación                                                                                                                                                                   |
| Eliminar notificación (HU 4)  | segundo Sprint | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211` NotificacionesRrhh  | NOT-08 Eliminar la notificación                                                                                                                                                                                 |
| Registrar empleado (HU 5)     | primer Sprint  | `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:180` FormularioEmpleado       | EMP-01 Registrar al empleado, EMP-02 Importar empleados (sin implementar, responde 501)                                                                                                                         |
| Consultar empleado (HU 6)     | primer Sprint  | `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223` GestionEmpleados           | EMP-03 Listar los empleados, EMP-04 Ver los datos de un empleado, EMP-05 Ver el saldo disponible del empleado                                                                                                   |
| Modificar empleado (HU 5)     | segundo Sprint | `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:180` FormularioEmpleado       | EMP-06 Guardar los cambios del empleado                                                                                                                                                                         |
| Eliminar empleado (HU 6)      | segundo Sprint | `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223` GestionEmpleados           | EMP-07 Desactivar al empleado                                                                                                                                                                                   |
| Registrar empresa (HU 7)      | primer Sprint  | `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104` AdministrarEmpresas      | EMR-01 Registrar la empresa                                                                                                                                                                                     |
| Consultar empresa (HU 8)      | primer Sprint  | `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104` AdministrarEmpresas      | EMR-02 Listar las empresas cliente, EMR-03 Ver la ficha de la empresa, EMR-04 Listar los tipos de anticipo de la empresa, EMR-05 Consultar a quién se avisa en cada evento                                      |
| Modificar empresa (HU 7)      | segundo Sprint | `frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:32` DetalleEmpresa                 | EMR-06 Guardar los cambios de la empresa, EMR-07 Configurar los tipos de anticipo, EMR-08 Cambiar las reglas de aviso (sin implementar, responde 501)                                                           |
| Eliminar empresa (HU 8)       | segundo Sprint | `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104` AdministrarEmpresas      | EMR-09 Dar de baja la empresa                                                                                                                                                                                   |

Recorridos que no son de una sola historia: USU-01 Listar los usuarios de la empresa, USU-02 Crear un usuario de la empresa, USU-03 Cambiar el rol o el estado de un usuario, USU-04 Desactivar a un usuario, USU-05 Consultar el registro de auditoría (sin implementar, responde 501), ACC-01 Iniciar sesión, ACC-02 Leer los datos del usuario con sesión, ACC-03 Aceptar la política de datos, ACC-04 Pedir el enlace para recuperar la clave, ACC-05 Cambiar la clave con el enlace, SIS-01 Comprobar que la API responde, SIS-02 Entregar el contrato de la API.

## Los diagramas que citan los comentarios

| Número      | Diagrama                                                                 | Dónde está                                      |
| ----------- | ------------------------------------------------------------------------ | ----------------------------------------------- |
| 01          | Diagrama de Contenedores                                                 | Trello, tarjeta «Diagrama de Contenedores»      |
| 18          | Árbol de Componentes de React (frontend)                                 | Trello, tarjeta «Árbol de Componentes de React» |
| 21          | Diagrama de Clases del backend, por filas (capas) y columnas (módulos)   | Trello, tarjeta «Diagrama de Clases»            |
| 33          | Diagrama de Componentes de la API REST                                   | Trello, tarjeta «Diagramas de Componentes»      |
| 32          | Diagrama de Componentes del Worker de correos                            | Trello, tarjeta «Diagramas de Componentes»      |
| 34, 04 y 05 | Secuencia de Crear solicitud (base y detallada)                          | Drive, carpeta «6 Diagramas de secuencia»       |
| 10, 11 y 12 | Secuencias de Registrar empleado, Registrar empresa y Crear notificación | Drive, carpeta «6 Diagramas de secuencia»       |

Los diagramas publicados son del primer Sprint. Lo que se agregó en el segundo Sprint lo dice en su comentario.

## Pantallas

| Dirección                    | Menú (rol)                                                                        | Título en la pantalla                           | Componente                                                                                   | Historias                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/ingresar`                  | sin opción de menú                                                                | Iniciar sesión                                  | `frontend/src/modules/empresas/paginas/Ingresar.tsx:42` Ingresar                             | Acceso                                                                                            |
| `/recuperar-clave`           | sin opción de menú                                                                | Recuperar contraseña                            | `frontend/src/modules/empresas/paginas/RecuperarClave.tsx:18` RecuperarClave                 | Acceso                                                                                            |
| `/restablecer-clave`         | sin opción de menú                                                                | Enlace inválido / Nueva contraseña              | `frontend/src/modules/empresas/paginas/RestablecerClave.tsx:19` RestablecerClave             | Acceso                                                                                            |
| `/consentimiento`            | sin opción de menú                                                                | Política de protección de datos                 | `frontend/src/modules/empresas/paginas/Consentimiento.tsx:21` Consentimiento                 | Acceso                                                                                            |
| `/`                          | sin opción de menú                                                                |                                                 | `frontend/src/App.tsx:29` InicioSegunRol                                                     |                                                                                                   |
| `/solicitudes`               | «Mis solicitudes» (Empleado); «Solicitudes» (RRHH, Finanzas); «Pagos» (Tesorería) | Solicitudes de anticipo                         | `frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:73` Solicitudes                    | Consultar solicitudes                                                                             |
| `/solicitudes/nueva`         | «Nueva solicitud» (Empleado)                                                      | Nueva solicitud / Nueva solicitud de anticipo   | `frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:40` NuevaSolicitud              | Crear solicitud, Consultar empresa                                                                |
| `/solicitudes/:id`           | sin opción de menú                                                                | Solicitud / Solicitud de anticipo               | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97` DetalleSolicitud          | Crear solicitud, Aprobar solicitud, Pagar solicitud, Consultar solicitudes, Consultar empresa     |
| `/consultas`                 | «Consultar solicitudes» (RRHH, Finanzas)                                          | Consultar solicitudes / Tiempos de respuesta    | `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes | Consultar solicitudes, Consultar empleado, Consultar empresa                                      |
| `/empresas`                  | «Mi empresa» (RRHH); «Empresas cliente» (Administrador de la plataforma)          | Empresas y seguridad                            | `frontend/src/modules/empresas/paginas/Empresas.tsx:19` Empresas                             | Registrar empresa, Consultar empresa, Modificar empresa, Eliminar empresa, Usuarios de la empresa |
| `/empleados`                 | «Mi información» (Empleado); «Empleados» (RRHH)                                   | Empleados                                       | `frontend/src/modules/empleados/paginas/Empleados.tsx:25` Empleados                          | Registrar empleado, Consultar empleado, Modificar empleado, Eliminar empleado, Consultar empresa  |
| `/notificaciones`            | «Avisos» (Empleado, RRHH, Tesorería, Finanzas)                                    | Mis avisos                                      | `frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76` Notificaciones           | Consultar notificación                                                                            |
| `/comunicados`               | «Notificaciones» (RRHH)                                                           | Notificaciones al personal / Nueva notificación | `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:211` NotificacionesRrhh  | Crear notificación, Consultar notificación, Modificar notificación, Eliminar notificación         |
| `(cualquier otra dirección)` | sin opción de menú                                                                | Página no encontrada                            | `frontend/src/shared/paginas/NoEncontrado.tsx:13` NoEncontrado                               |                                                                                                   |

Una pantalla se arma con varios componentes. Los que tienen botones propios:

| Componente           | Archivo                                                                   | Acciones                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FormularioEmpleado   | `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:180`       | `guardar()` línea 280: Guardar los cambios del empleado; `guardar()` línea 280: Registrar al empleado                                                                       |
| GestionEmpleados     | `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223`         | `desactivar()` línea 325: Desactivar al empleado                                                                                                                            |
| AdministrarEmpresas  | `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:104`       | `cargar()` línea 129: Listar las empresas cliente; `registrar()` línea 160: Registrar la empresa; `desactivar()` línea 202: Dar de baja la empresa                          |
| DetalleEmpresa       | `frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:32`             | `guardar()` línea 65: Guardar los cambios de la empresa                                                                                                                     |
| TiposDeAnticipo      | `frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32`            | `guardar()` línea 81: Configurar los tipos de anticipo                                                                                                                      |
| UsuariosEmpresa      | `frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:35`            | `cargar()` línea 66: Listar los usuarios de la empresa; `crear()` línea 88: Crear un usuario de la empresa; `cambiar()` línea 118: Cambiar el rol o el estado de un usuario |
| ComunicadosRecibidos | `frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32` | `marcarLeido()` línea 62: Marcar la notificación como leída                                                                                                                 |
| Soportes             | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446`       | `descargar()` línea 472: Descargar un soporte; `subir()` línea 490: Adjuntar un soporte                                                                                     |
| AccionesBorrador     | `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597`       | `guardar()` línea 636: Cambiar el monto del borrador; `enviar()` línea 665: Enviar la solicitud; `descartar()` línea 678: Descartar o cancelar la solicitud                 |

## Recorridos por historia

Cada recorrido es un pedido a la API, del botón a la base de datos y de vuelta. Los pasos van en el orden en que se ejecutan.

### Crear solicitud

Épica Gestión de solicitudes, primer Sprint. Diagramas de secuencia: 34, 04, 05.

#### SOL-01 Guardar el borrador

Pedido: `POST /api/solicitudes`. El paso 7 se busca como `SOL-01.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:92` guardar (pantalla, en NuevaSolicitud)
2. `frontend/src/modules/solicitudes/api.ts:87` crearSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:179` ruta POST /api/solicitudes (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:702` crear (servicio)
8. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326` empleadoDe (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1410` exigirConsentimiento (servicio)
11. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:219` tieneConsentimiento (servicio)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
13. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1431` tipoDisponible (servicio)
14. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
15. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
16. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1453` empleadoActivo (servicio)
17. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
18. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
19. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
20. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472` saldoBase (servicio)
21. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:101` obtenerSaldo (servicio)
22. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
23. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
24. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
25. `backend/src/modules/solicitudes/datos/consultas.ts:41` montosDeEmpleado (datos)
26. `backend/src/modules/solicitudes/dominio/montos.ts:44` aCentimos (dominio)
27. `backend/src/modules/solicitudes/dominio/montos.ts:99` calcularAprobable (dominio)
28. `backend/src/modules/solicitudes/dominio/montos.ts:63` aMonto (dominio)
29. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
30. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
31. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1498` saldoVivo (servicio)

#### SOL-02 Cambiar el monto del borrador

Pedido: `PATCH /api/solicitudes/:id`. El paso 7 se busca como `SOL-02.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:636` guardar (pantalla, en AccionesBorrador)
2. `frontend/src/modules/solicitudes/api.ts:103` editarSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:243` ruta PATCH /api/solicitudes/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:753` editar (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
12. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472` saldoBase (servicio)
13. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:101` obtenerSaldo (servicio)
14. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
15. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
16. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
17. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
18. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
19. `backend/src/modules/solicitudes/datos/consultas.ts:41` montosDeEmpleado (datos)
20. `backend/src/modules/solicitudes/dominio/montos.ts:44` aCentimos (dominio)
21. `backend/src/modules/solicitudes/dominio/montos.ts:99` calcularAprobable (dominio)
22. `backend/src/modules/solicitudes/dominio/montos.ts:63` aMonto (dominio)
23. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
24. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
25. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1498` saldoVivo (servicio)

#### SOL-03 Adjuntar un soporte

Pedido: `POST /api/solicitudes/:id/soportes`. El paso 7 se busca como `SOL-03.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:490` subir (pantalla, en Soportes)
2. `frontend/src/modules/solicitudes/api.ts:122` adjuntarSoporte (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:270` ruta POST /api/solicitudes/:id/soportes (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:256` idValido (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:106` recibirArchivo (ruta)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:803` adjuntarSoporte (servicio)
12. `backend/src/modules/solicitudes/dominio/archivos.ts:38` detectarMime (dominio)
13. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
14. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
15. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
16. `backend/src/modules/solicitudes/dominio/archivos.ts:54` nombreSeguro (dominio)
17. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1616` guardarSoporte (servicio)
18. `backend/src/modules/solicitudes/dominio/cifrado.ts:76` cifrar (dominio)
19. `backend/src/modules/solicitudes/datos/almacen.ts:171` guardar (datos)
20. `backend/src/modules/solicitudes/datos/almacen.ts:147` ruta (datos)
21. `backend/src/modules/solicitudes/dominio/cifrado.ts:121` sha256 (dominio)
22. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
23. `backend/src/modules/solicitudes/datos/almacen.ts:206` eliminar (datos)
24. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)

#### SOL-04 Quitar un soporte

Pedido: `DELETE /api/solicitudes/:id/soportes/:soporteId`. El paso 7 se busca como `SOL-04.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:446` Soportes (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:139` quitarSoporte (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:337` ruta DELETE /api/solicitudes/:id/soportes/:soporteId (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:852` eliminarSoporte (servicio)
10. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
12. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
13. `backend/src/modules/solicitudes/datos/almacen.ts:206` eliminar (datos)
14. `backend/src/modules/solicitudes/datos/almacen.ts:147` ruta (datos)
15. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)

#### SOL-05 Enviar la solicitud

Pedido: `POST /api/solicitudes/:id/enviar`. El paso 7 se busca como `SOL-05.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:665` enviar (pantalla, en AccionesBorrador)
2. `frontend/src/modules/solicitudes/api.ts:172` enviarSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:351` ruta POST /api/solicitudes/:id/enviar (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:930` enviar (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1410` exigirConsentimiento (servicio)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:219` tieneConsentimiento (servicio)
13. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
14. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
15. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1431` tipoDisponible (servicio)
16. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
17. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
18. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1453` empleadoActivo (servicio)
19. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
20. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
21. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:86` obtenerEmpresa (servicio)
22. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
23. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472` saldoBase (servicio)
24. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:101` obtenerSaldo (servicio)
25. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
26. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
27. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
28. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676` enTransaccionAuditada (servicio)
29. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
30. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
31. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
32. `backend/src/modules/solicitudes/datos/consultas.ts:77` bloquearSaldo (datos)
33. `backend/src/modules/solicitudes/datos/consultas.ts:41` montosDeEmpleado (datos)
34. `backend/src/modules/solicitudes/dominio/montos.ts:44` aCentimos (dominio)
35. `backend/src/modules/solicitudes/dominio/montos.ts:99` calcularAprobable (dominio)
36. `backend/src/modules/solicitudes/dominio/montos.ts:63` aMonto (dominio)
37. `backend/src/modules/solicitudes/dominio/planilla.ts:110` generarPlanilla (dominio)
38. `backend/src/modules/solicitudes/dominio/planilla.ts:133` texto (dominio)
39. `backend/src/modules/solicitudes/dominio/planilla.ts:86` imprimible (dominio)
40. `backend/src/modules/solicitudes/dominio/planilla.ts:158` seccion (dominio)
41. `backend/src/modules/solicitudes/dominio/planilla.ts:228` linea (dominio)
42. `backend/src/modules/solicitudes/dominio/planilla.ts:244` partir (dominio)
43. `backend/src/modules/solicitudes/dominio/planilla.ts:49` etiquetaCausal (dominio)
44. `backend/src/modules/solicitudes/dominio/planilla.ts:64` formatoMonto (dominio)
45. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1616` guardarSoporte (servicio)
46. `backend/src/modules/solicitudes/dominio/cifrado.ts:76` cifrar (dominio)
47. `backend/src/modules/solicitudes/datos/almacen.ts:171` guardar (datos)
48. `backend/src/modules/solicitudes/datos/almacen.ts:147` ruta (datos)
49. `backend/src/modules/solicitudes/dominio/cifrado.ts:121` sha256 (dominio)
50. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
51. `backend/src/modules/solicitudes/datos/almacen.ts:206` eliminar (datos)
52. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)
53. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1653` cambio (servicio)
54. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574` actualizarEstado (servicio)
55. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714` aplicarEfectos (servicio)
56. `backend/src/shared/eventos/bus.ts:68` publicar (bus de eventos)
57. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136` registrarSuscriptores (servicio)
58. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166` procesar (servicio)
59. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52` registrar (servicio)
60. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71` conDegradacion (servicio)
61. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78` obtenerSolicitud (servicio)
62. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202` resolverReceptores (servicio)
63. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266` avisar (servicio)
64. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135` recalcularSaldo (servicio)
65. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379` detalle (servicio)
66. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
67. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
68. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
69. `backend/src/modules/solicitudes/datos/filas.ts:175` aInstruccion (datos)

#### SOL-06 Descartar o cancelar la solicitud

Pedido: `POST /api/solicitudes/:id/cancelar`. El paso 7 se busca como `SOL-06.07` entre corchetes.

1. Empieza en cualquiera de estas:
   - `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:97` DetalleSolicitud (pantalla)
   - `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:678` descartar (pantalla, en AccionesBorrador)
2. `frontend/src/modules/solicitudes/api.ts:187` cancelarSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:364` ruta POST /api/solicitudes/:id/cancelar (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1060` cancelar (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676` enTransaccionAuditada (servicio)
11. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
13. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
14. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
15. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
16. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1553` transicion (servicio)
17. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574` actualizarEstado (servicio)
18. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1653` cambio (servicio)
19. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714` aplicarEfectos (servicio)
20. `backend/src/shared/eventos/bus.ts:68` publicar (bus de eventos)
21. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136` registrarSuscriptores (servicio)
22. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166` procesar (servicio)
23. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:86` obtenerEmpresa (servicio)
24. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52` registrar (servicio)
25. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71` conDegradacion (servicio)
26. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78` obtenerSolicitud (servicio)
27. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
28. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202` resolverReceptores (servicio)
29. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266` avisar (servicio)
30. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)
31. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135` recalcularSaldo (servicio)
32. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
33. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
34. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
35. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379` detalle (servicio)
36. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
37. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
38. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
39. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
40. `backend/src/modules/solicitudes/datos/filas.ts:175` aInstruccion (datos)

### Aprobar solicitud

Épica Gestión de solicitudes, primer Sprint.

#### SOL-07 Aprobar o rechazar la solicitud

Pedido: `PATCH /api/solicitudes/:id/decision`. El paso 7 se busca como `SOL-07.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:807` DecisionRrhh (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:204` decidirSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:376` ruta PATCH /api/solicitudes/:id/decision (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1095` decidir (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
12. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1472` saldoBase (servicio)
13. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:101` obtenerSaldo (servicio)
14. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
15. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
16. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
17. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
18. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
19. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676` enTransaccionAuditada (servicio)
20. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
21. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
22. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
23. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1553` transicion (servicio)
24. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574` actualizarEstado (servicio)
25. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1653` cambio (servicio)
26. `backend/src/modules/solicitudes/dominio/montos.ts:44` aCentimos (dominio)
27. `backend/src/modules/solicitudes/datos/consultas.ts:77` bloquearSaldo (datos)
28. `backend/src/modules/solicitudes/datos/consultas.ts:41` montosDeEmpleado (datos)
29. `backend/src/modules/solicitudes/dominio/montos.ts:99` calcularAprobable (dominio)
30. `backend/src/modules/solicitudes/dominio/montos.ts:63` aMonto (dominio)
31. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714` aplicarEfectos (servicio)
32. `backend/src/shared/eventos/bus.ts:68` publicar (bus de eventos)
33. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136` registrarSuscriptores (servicio)
34. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166` procesar (servicio)
35. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:86` obtenerEmpresa (servicio)
36. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52` registrar (servicio)
37. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71` conDegradacion (servicio)
38. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78` obtenerSolicitud (servicio)
39. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202` resolverReceptores (servicio)
40. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266` avisar (servicio)
41. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)
42. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135` recalcularSaldo (servicio)
43. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379` detalle (servicio)
44. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
45. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
46. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
47. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
48. `backend/src/modules/solicitudes/datos/filas.ts:175` aInstruccion (datos)

#### SOL-08 Descargar un soporte

Pedido: `GET /api/solicitudes/:id/soportes/:soporteId`. El paso 7 se busca como `SOL-08.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:472` descargar (pantalla, en Soportes)
2. `frontend/src/modules/solicitudes/api.ts:150` descargarSoporte (cliente de la API)
3. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
4. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:290` ruta GET /api/solicitudes/:id/soportes/:soporteId (ruta de la API)
5. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
6. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
7. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
8. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:880` descargarSoporte (servicio)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
11. `backend/src/modules/solicitudes/datos/almacen.ts:189` leer (datos)
12. `backend/src/modules/solicitudes/datos/almacen.ts:147` ruta (datos)
13. `backend/src/modules/solicitudes/dominio/cifrado.ts:94` descifrar (dominio)
14. `backend/src/modules/solicitudes/dominio/cifrado.ts:121` sha256 (dominio)
15. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
16. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
17. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:133` disposicion (ruta)

### Pagar solicitud

Épica Gestión de solicitudes, segundo Sprint.

#### SOL-09 Confirmar el pago

Pedido: `POST /api/solicitudes/:id/confirmacion-pago`. El paso 7 se busca como `SOL-09.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895` InstruccionPago (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:225` confirmarPago (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:391` ruta POST /api/solicitudes/:id/confirmacion-pago (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1221` confirmarPago (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1676` enTransaccionAuditada (servicio)
11. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
13. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
14. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
15. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
16. `backend/src/shared/fechas/zona-caracas.ts:22` hoyEnCaracas (apoyo)
17. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1553` transicion (servicio)
18. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1574` actualizarEstado (servicio)
19. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1653` cambio (servicio)
20. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1714` aplicarEfectos (servicio)
21. `backend/src/shared/eventos/bus.ts:68` publicar (bus de eventos)
22. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136` registrarSuscriptores (servicio)
23. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:166` procesar (servicio)
24. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:86` obtenerEmpresa (servicio)
25. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:52` registrar (servicio)
26. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:71` conDegradacion (servicio)
27. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:78` obtenerSolicitud (servicio)
28. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
29. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:202` resolverReceptores (servicio)
30. `backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:266` avisar (servicio)
31. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1763` registrarFallo (servicio)
32. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135` recalcularSaldo (servicio)
33. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
34. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
35. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
36. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379` detalle (servicio)
37. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
38. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
39. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
40. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
41. `backend/src/modules/solicitudes/datos/filas.ts:175` aInstruccion (datos)

#### SOL-10 Descargar la constancia del pago

Pedido: `GET /api/solicitudes/:id/constancia`. El paso 7 se busca como `SOL-10.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:895` InstruccionPago (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:321` descargarConstancia (cliente de la API)
3. `frontend/src/modules/solicitudes/api.ts:266` descargar (cliente de la API)
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:317` ruta GET /api/solicitudes/:id/constancia (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:611` constancia (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:86` obtenerEmpresa (servicio)
13. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
14. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
15. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
16. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
17. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
18. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
19. `backend/src/modules/solicitudes/dominio/constancia.ts:98` generarConstancia (dominio)
20. `backend/src/modules/solicitudes/dominio/constancia.ts:120` texto (dominio)
21. `backend/src/modules/solicitudes/dominio/planilla.ts:86` imprimible (dominio)
22. `backend/src/modules/solicitudes/dominio/planilla.ts:64` formatoMonto (dominio)
23. `backend/src/modules/solicitudes/dominio/constancia.ts:80` fechaCivil (dominio)
24. `backend/src/modules/solicitudes/dominio/constancia.ts:166` seccion (dominio)
25. `backend/src/modules/solicitudes/dominio/planilla.ts:228` linea (dominio)
26. `backend/src/modules/solicitudes/dominio/planilla.ts:244` partir (dominio)
27. `backend/src/modules/solicitudes/dominio/planilla.ts:49` etiquetaCausal (dominio)
28. `backend/src/modules/solicitudes/dominio/constancia.ts:66` fechaHora (dominio)
29. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
30. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
31. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:133` disposicion (ruta)

### Consultar solicitudes

Épica Gestión de solicitudes, segundo Sprint.

#### SOL-11 Listar las solicitudes

Pedido: `GET /api/solicitudes`. El paso 7 se busca como `SOL-11.07` entre corchetes.

1. Empieza en cualquiera de estas:
   - `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:112` useSolicitudesEnCurso (pantalla)
   - `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes (pantalla)
   - `frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:73` Solicitudes (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:53` listarSolicitudes (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:166` ruta GET /api/solicitudes (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
8. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:260` listar (servicio)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326` empleadoDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:278` agregar (servicio)
12. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
13. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
14. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
15. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
16. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
17. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
18. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)

#### SOL-12 Ver el detalle de la solicitud

Pedido: `GET /api/solicitudes/:id`. El paso 7 se busca como `SOL-12.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:121` recargar (pantalla, en DetalleSolicitud)
2. `frontend/src/modules/solicitudes/api.ts:76` obtenerSolicitud (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:231` ruta GET /api/solicitudes/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:682` obtener (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1346` cargar (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
12. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1379` detalle (servicio)
13. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
14. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
15. `backend/src/modules/solicitudes/datos/filas.ts:74` aSolicitud (datos)
16. `backend/src/modules/solicitudes/datos/filas.ts:59` iso (datos)
17. `backend/src/modules/solicitudes/datos/filas.ts:130` aSoporte (datos)
18. `backend/src/modules/solicitudes/datos/filas.ts:175` aInstruccion (datos)

#### SOL-13 Ver los totales con filtros

Pedido: `GET /api/solicitudes/totales`. El paso 7 se busca como `SOL-13.07` entre corchetes.

1. `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes (pantalla)
2. `frontend/src/modules/solicitudes/api.ts:352` obtenerTotales (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:195` ruta GET /api/solicitudes/totales (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:371` totales (servicio)
8. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:329` condicionesDe (servicio)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326` empleadoDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:344` agregar (servicio)
12. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:393` horas (servicio)
13. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
14. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
15. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
16. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
17. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:466` orden (servicio)
18. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:444` horasRedondeadas (servicio)

#### SOL-14 Exportar la consulta a Excel

Pedido: `GET /api/solicitudes/exportar`. El paso 7 se busca como `SOL-14.07` entre corchetes.

1. Empieza en cualquiera de estas:
   - `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:228` exportar (pantalla, en ConsultarSolicitudes)
   - `frontend/src/modules/solicitudes/paginas/Solicitudes.tsx:99` exportar (pantalla, en Solicitudes)
2. `frontend/src/modules/solicitudes/api.ts:306` exportarSolicitudes (cliente de la API)
3. `frontend/src/modules/solicitudes/api.ts:266` descargar (cliente de la API)
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:210` ruta GET /api/solicitudes/exportar (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:506` exportar (servicio)
8. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:329` condicionesDe (servicio)
9. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309` empresaDe (servicio)
10. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1326` empleadoDe (servicio)
11. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:344` agregar (servicio)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134` listarTiposAnticipo (servicio)
13. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
14. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
15. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
16. `backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1526` resumenesDeEmpleados (servicio)
17. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
18. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
19. `backend/src/modules/solicitudes/dominio/csv.ts:69` fechaCsv (dominio)
20. `backend/src/modules/solicitudes/dominio/csv.ts:55` montoCsv (dominio)
21. `backend/src/modules/solicitudes/dominio/csv.ts:40` aCsv (dominio)
22. `backend/src/modules/solicitudes/dominio/csv.ts:21` celda (dominio)
23. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
24. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
25. `backend/src/shared/fechas/zona-caracas.ts:22` hoyEnCaracas (apoyo)
26. `backend/src/modules/solicitudes/rutas/rutas-solicitudes.ts:133` disposicion (ruta)

### Crear notificación

Épica Gestión de notificaciones, primer Sprint. Diagramas de secuencia: 12.

#### NOT-01 Enviar la notificación al personal

Pedido: `POST /api/comunicados`. El paso 7 se busca como `NOT-01.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:264` crear (pantalla, en NotificacionesRrhh)
2. `frontend/src/modules/notificaciones/api.ts:87` crearComunicado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:77` ruta POST /api/comunicados (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:132` crear (servicio)
8. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
9. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
10. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:454` auditar (servicio)
11. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
12. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
13. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85` base (servicio)

### Consultar notificación

Épica Gestión de notificaciones, primer Sprint.

#### NOT-02 Listar las notificaciones enviadas

Pedido: `GET /api/comunicados`. El paso 7 se busca como `NOT-02.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:229` cargar (pantalla, en NotificacionesRrhh)
2. `frontend/src/modules/notificaciones/api.ts:76` listarComunicadosEnviados (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:63` ruta GET /api/comunicados (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
8. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:189` listarEnviadas (servicio)
9. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
10. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:430` contar (servicio)
11. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85` base (servicio)
12. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)

#### NOT-03 Listar las notificaciones recibidas

Pedido: `GET /api/comunicados/recibidos`. El paso 7 se busca como `NOT-03.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:32` ComunicadosRecibidos (pantalla)
2. `frontend/src/modules/notificaciones/api.ts:127` listarComunicadosRecibidos (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:91` ruta GET /api/comunicados/recibidos (ruta de la API)
6. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
7. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:233` listarRecibidas (servicio)
8. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)
9. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:430` contar (servicio)
10. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85` base (servicio)

#### NOT-04 Marcar la notificación como leída

Pedido: `PATCH /api/comunicados/:id/leido`. El paso 7 se busca como `NOT-04.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/ComunicadosRecibidos.tsx:62` marcarLeido (pantalla, en ComunicadosRecibidos)
2. `frontend/src/modules/notificaciones/api.ts:141` marcarComunicadoLeido (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:108` ruta PATCH /api/comunicados/:id/leido (ruta de la API)
6. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
7. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
8. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:284` marcarLeido (servicio)
9. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:401` cargar (servicio)
10. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85` base (servicio)

#### NOT-05 Listar los avisos de las solicitudes

Pedido: `GET /api/notificaciones`. El paso 7 se busca como `NOT-05.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:76` Notificaciones (pantalla)
2. `frontend/src/modules/notificaciones/api.ts:30` listarNotificaciones (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-notificaciones.ts:51` ruta GET /api/notificaciones (ruta de la API)
6. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
7. `backend/src/modules/notificaciones/servicios/servicio-bandeja.ts:58` listar (servicio)
8. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)
9. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
10. `backend/src/modules/notificaciones/datos/filas.ts:45` aNotificacion (datos)

#### NOT-06 Marcar el aviso como leído

Pedido: `PATCH /api/notificaciones/:id/leida`. El paso 7 se busca como `NOT-06.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/Notificaciones.tsx:136` marcarLeida (pantalla, en Notificaciones)
2. `frontend/src/modules/notificaciones/api.ts:50` marcarNotificacionLeida (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-notificaciones.ts:68` ruta PATCH /api/notificaciones/:id/leida (ruta de la API)
6. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
7. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
8. `backend/src/modules/notificaciones/servicios/servicio-bandeja.ts:116` marcarLeida (servicio)
9. `backend/src/modules/notificaciones/datos/filas.ts:45` aNotificacion (datos)

### Modificar notificación

Épica Gestión de notificaciones, segundo Sprint.

#### NOT-07 Guardar los cambios de la notificación

Pedido: `PUT /api/comunicados/:id`. El paso 7 se busca como `NOT-07.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:291` modificar (pantalla, en NotificacionesRrhh)
2. `frontend/src/modules/notificaciones/api.ts:100` modificarComunicado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:122` ruta PUT /api/comunicados/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:309` modificar (servicio)
10. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
11. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
12. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:401` cargar (servicio)
13. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:454` auditar (servicio)
14. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
15. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
16. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:368` obtenerEnviada (servicio)
17. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:85` base (servicio)

### Eliminar notificación

Épica Gestión de notificaciones, segundo Sprint.

#### NOT-08 Eliminar la notificación

Pedido: `DELETE /api/comunicados/:id`. El paso 7 se busca como `NOT-08.07` entre corchetes.

1. `frontend/src/modules/notificaciones/paginas/NotificacionesRrhh.tsx:314` eliminar (pantalla, en NotificacionesRrhh)
2. `frontend/src/modules/notificaciones/api.ts:113` eliminarComunicado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/notificaciones/rutas/rutas-comunicados.ts:137` ruta DELETE /api/comunicados/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:347` eliminar (servicio)
10. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
11. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
12. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:401` cargar (servicio)
13. `backend/src/modules/notificaciones/servicios/servicio-comunicados.ts:454` auditar (servicio)
14. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
15. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

### Registrar empleado

Épica Gestión de empleados, primer Sprint. Diagramas de secuencia: 10.

#### EMP-01 Registrar al empleado

Pedido: `POST /api/empleados`. El paso 7 se busca como `EMP-01.07` entre corchetes.

1. `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:280` guardar (pantalla, en FormularioEmpleado)
2. `frontend/src/modules/empleados/api.ts:80` registrarEmpleado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:65` ruta POST /api/empleados (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:301` registrar (servicio)
8. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
9. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:529` tiposConSaldo (servicio)
10. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134` listarTiposAnticipo (servicio)
11. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
12. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
13. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
14. `backend/src/shared/fechas/zona-caracas.ts:22` hoyEnCaracas (apoyo)
15. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
16. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
17. `backend/src/modules/empleados/datos/saldos.ts:48` guardarSaldo (datos)
18. `backend/src/modules/empleados/dominio/calculo.ts:307` calcularSaldo (dominio)
19. `backend/src/modules/empleados/dominio/calculo.ts:156` mesesCompletos (dominio)
20. `backend/src/modules/empleados/dominio/calculo.ts:178` diasDeGarantia (dominio)
21. `backend/src/modules/empleados/dominio/calculo.ts:62` aCentimos (dominio)
22. `backend/src/modules/empleados/dominio/calculo.ts:203` calcularGarantia (dominio)
23. `backend/src/modules/empleados/dominio/calculo.ts:238` calcularTope (dominio)
24. `backend/src/modules/empleados/dominio/calculo.ts:79` aMonto (dominio)
25. `backend/src/modules/empleados/dominio/calculo.ts:254` calcularDisponible (dominio)
26. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
27. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
28. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### EMP-02 Importar empleados (sin implementar, responde 501)

Pedido: `POST /api/empleados/importar`. El paso 7 se busca como `EMP-02.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware)
2. `backend/src/modules/empleados/rutas/rutas-empleados.ts:80` ruta POST /api/empleados/importar (ruta de la API)
3. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)

### Consultar empleado

Épica Gestión de empleados, primer Sprint.

#### EMP-03 Listar los empleados

Pedido: `GET /api/empleados`. El paso 7 se busca como `EMP-03.07` entre corchetes.

1. Empieza en cualquiera de estas:
   - `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:223` GestionEmpleados (pantalla)
   - `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes (pantalla)
2. `frontend/src/modules/empleados/api.ts:48` listarEmpleados (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:53` ruta GET /api/empleados (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
8. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:189` listar (servicio)
9. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
10. `backend/src/modules/empleados/dominio/esquemas.ts:265` escaparComodines (dominio)
11. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
12. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)

#### EMP-04 Ver los datos de un empleado

Pedido: `GET /api/empleados/:id`. El paso 7 se busca como `EMP-04.07` entre corchetes.

1. `frontend/src/modules/empleados/paginas/MiInformacion.tsx:47` MiInformacion (pantalla)
2. `frontend/src/modules/empleados/api.ts:69` obtenerEmpleado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:89` ruta GET /api/empleados/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:277` obtener (servicio)
10. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247` cargarEmpleadoAutorizado (servicio)
11. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
12. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)

#### EMP-05 Ver el saldo disponible del empleado

Pedido: `GET /api/empleados/:id/saldos`. El paso 7 se busca como `EMP-05.07` entre corchetes.

1. `frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51` SaldoEmpleado (pantalla)
2. `frontend/src/modules/empleados/api.ts:119` obtenerSaldos (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:131` ruta GET /api/empleados/:id/saldos (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247` cargarEmpleadoAutorizado (servicio)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
10. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:165` listarSaldos (servicio)
11. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134` listarTiposAnticipo (servicio)
12. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
13. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
14. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
15. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:135` recalcularSaldo (servicio)
16. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
17. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
18. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:111` obtenerTipoAnticipo (servicio)
19. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:188` recalcular (servicio)
20. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:220` enTurno (servicio)
21. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:50` montosPorEmpleado (servicio)
22. `backend/src/shared/fechas/zona-caracas.ts:22` hoyEnCaracas (apoyo)
23. `backend/src/modules/empleados/datos/saldos.ts:48` guardarSaldo (datos)

### Modificar empleado

Épica Gestión de empleados, segundo Sprint.

#### EMP-06 Guardar los cambios del empleado

Pedido: `PUT /api/empleados/:id`. El paso 7 se busca como `EMP-06.07` entre corchetes.

1. `frontend/src/modules/empleados/paginas/FormularioEmpleado.tsx:280` guardar (pantalla, en FormularioEmpleado)
2. `frontend/src/modules/empleados/api.ts:93` modificarEmpleado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:103` ruta PUT /api/empleados/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:371` modificar (servicio)
10. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
11. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247` cargarEmpleadoAutorizado (servicio)
12. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:508` montosPorTipo (servicio)
13. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:529` tiposConSaldo (servicio)
14. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:134` listarTiposAnticipo (servicio)
15. `backend/src/modules/empleados/dominio/calculo.ts:339` tieneSaldo (dominio)
16. `backend/src/modules/solicitudes/servicios/servicio-solicitudes-pg.ts:50` montosPorEmpleado (servicio)
17. `backend/src/modules/solicitudes/datos/consultas.ts:41` montosDeEmpleado (datos)
18. `backend/src/modules/solicitudes/dominio/montos.ts:63` aMonto (dominio)
19. `backend/src/shared/fechas/zona-caracas.ts:22` hoyEnCaracas (apoyo)
20. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
21. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
22. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:134` camposModificados (servicio)
23. `backend/src/modules/empleados/dominio/calculo.ts:62` aCentimos (dominio)
24. `backend/src/modules/empleados/datos/saldos.ts:48` guardarSaldo (datos)
25. `backend/src/modules/empleados/dominio/calculo.ts:307` calcularSaldo (dominio)
26. `backend/src/modules/empleados/dominio/calculo.ts:156` mesesCompletos (dominio)
27. `backend/src/modules/empleados/dominio/calculo.ts:178` diasDeGarantia (dominio)
28. `backend/src/modules/empleados/dominio/calculo.ts:203` calcularGarantia (dominio)
29. `backend/src/modules/empleados/dominio/calculo.ts:238` calcularTope (dominio)
30. `backend/src/modules/empleados/dominio/calculo.ts:79` aMonto (dominio)
31. `backend/src/modules/empleados/dominio/calculo.ts:254` calcularDisponible (dominio)
32. `backend/src/modules/empleados/datos/filas.ts:93` aSaldo (datos)
33. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
34. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

### Eliminar empleado

Épica Gestión de empleados, segundo Sprint.

#### EMP-07 Desactivar al empleado

Pedido: `DELETE /api/empleados/:id`. El paso 7 se busca como `EMP-07.07` entre corchetes.

1. `frontend/src/modules/empleados/paginas/GestionEmpleados.tsx:325` desactivar (pantalla, en GestionEmpleados)
2. `frontend/src/modules/empleados/api.ts:106` desactivarEmpleado (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empleados/rutas/rutas-empleados.ts:118` ruta DELETE /api/empleados/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:475` desactivar (servicio)
10. `backend/src/shared/middleware/autenticacion.ts:188` empresaDelUsuario (middleware)
11. `backend/src/modules/empleados/servicios/servicio-gestion-empleados.ts:247` cargarEmpleadoAutorizado (servicio)
12. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
13. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:244` registrarAuditoria (servicio)
14. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

### Registrar empresa

Épica Gestión de empresas, primer Sprint. Diagramas de secuencia: 11.

#### EMR-01 Registrar la empresa

Pedido: `POST /api/empresas`. El paso 7 se busca como `EMR-01.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:160` registrar (pantalla, en AdministrarEmpresas)
2. `frontend/src/modules/empresas/api.ts:55` registrarEmpresa (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:307` ruta POST /api/empresas (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:226` registrar (servicio)
8. `backend/src/modules/empresas/dominio/claves.ts:44` hashInutilizable (dominio)
9. `backend/src/modules/empresas/dominio/claves.ts:30` hashearClave (dominio)
10. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
11. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
12. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
13. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:216` enviarEnlaceCuentaNueva (servicio)
14. `backend/src/modules/empresas/dominio/claves.ts:88` firmarTokenRestablecer (dominio)
15. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:297` enlace (servicio)
16. `backend/src/modules/empresas/servicios/correo.ts:66` enviarEnSegundoPlano (servicio)

### Consultar empresa

Épica Gestión de empresas, primer Sprint.

#### EMR-02 Listar las empresas cliente

Pedido: `GET /api/empresas`. El paso 7 se busca como `EMR-02.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:129` cargar (pantalla, en AdministrarEmpresas)
2. `frontend/src/modules/empresas/api.ts:31` listarEmpresas (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:289` ruta GET /api/empresas (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
8. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:173` listar (servicio)
9. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
10. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)

#### EMR-03 Ver la ficha de la empresa

Pedido: `GET /api/empresas/:id`. El paso 7 se busca como `EMR-03.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/MiEmpresa.tsx:31` MiEmpresa (pantalla)
2. `frontend/src/modules/empresas/api.ts:44` obtenerEmpresa (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:320` ruta GET /api/empresas/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
11. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
12. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)

#### EMR-04 Listar los tipos de anticipo de la empresa

Pedido: `GET /api/empresas/:id/tipos-anticipo`. El paso 7 se busca como `EMR-04.07` entre corchetes.

1. Empieza en cualquiera de estas:
   - `frontend/src/modules/empleados/paginas/SaldoEmpleado.tsx:51` SaldoEmpleado (pantalla)
   - `frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:32` TiposDeAnticipo (pantalla)
   - `frontend/src/modules/solicitudes/paginas/ConsultarSolicitudes.tsx:113` ConsultarSolicitudes (pantalla)
   - `frontend/src/modules/solicitudes/paginas/DetalleSolicitud.tsx:597` AccionesBorrador (pantalla)
   - `frontend/src/modules/solicitudes/paginas/NuevaSolicitud.tsx:40` NuevaSolicitud (pantalla)
2. `frontend/src/modules/empresas/api.ts:103` listarTipos (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:363` ruta GET /api/empresas/:id/tipos-anticipo (ruta de la API)
6. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
10. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:381` listarTipos (servicio)
11. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
12. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
13. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)

#### EMR-05 Consultar a quién se avisa en cada evento

Pedido: `GET /api/empresas/:id/reglas-notificacion`. El paso 7 se busca como `EMR-05.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware)
2. `backend/src/modules/empresas/rutas/rutas-empresas.ts:392` ruta GET /api/empresas/:id/reglas-notificacion (ruta de la API)
3. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
4. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
5. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
6. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
7. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
8. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:535` listarReglas (servicio)
9. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
10. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
11. `backend/src/modules/empresas/datos/filas.ts:174` aRegla (datos)

### Modificar empresa

Épica Gestión de empresas, segundo Sprint.

#### EMR-06 Guardar los cambios de la empresa

Pedido: `PUT /api/empresas/:id`. El paso 7 se busca como `EMR-06.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/DetalleEmpresa.tsx:65` guardar (pantalla, en DetalleEmpresa)
2. `frontend/src/modules/empresas/api.ts:88` modificarEmpresa (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:334` ruta PUT /api/empresas/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:308` modificar (servicio)
10. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
11. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
12. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
13. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### EMR-07 Configurar los tipos de anticipo

Pedido: `PUT /api/empresas/:id/tipos-anticipo`. El paso 7 se busca como `EMR-07.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/TiposDeAnticipo.tsx:81` guardar (pantalla, en TiposDeAnticipo)
2. `frontend/src/modules/empresas/api.ts:115` configurarTipos (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:378` ruta PUT /api/empresas/:id/tipos-anticipo (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
11. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:407` configurarTipos (servicio)
12. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:484` validarTipo (servicio)
13. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:134` mismosElementos (servicio)
14. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
15. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:381` listarTipos (servicio)
16. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
17. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
18. `backend/src/modules/empresas/datos/filas.ts:136` aTipo (datos)
19. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### EMR-08 Cambiar las reglas de aviso (sin implementar, responde 501)

Pedido: `PUT /api/empresas/:id/reglas-notificacion`. El paso 7 se busca como `EMR-08.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware)
2. `backend/src/modules/empresas/rutas/rutas-empresas.ts:407` ruta PUT /api/empresas/:id/reglas-notificacion (ruta de la API)
3. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)

### Eliminar empresa

Épica Gestión de empresas, segundo Sprint.

#### EMR-09 Dar de baja la empresa

Pedido: `DELETE /api/empresas/:id`. El paso 7 se busca como `EMR-09.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/AdministrarEmpresas.tsx:202` desactivar (pantalla, en AdministrarEmpresas)
2. `frontend/src/modules/empresas/api.ts:68` desactivarEmpresa (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:350` ruta DELETE /api/empresas/:id (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
8. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
9. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:352` desactivar (servicio)
10. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
11. `backend/src/modules/empresas/servicios/servicio-gestion-empresas.ts:203` obtener (servicio)
12. `backend/src/modules/empresas/datos/filas.ts:91` aEmpresa (datos)
13. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

### Acceso

Inicio de sesión y clave, común a todas las historias.

#### ACC-01 Iniciar sesión

Pedido: `POST /api/auth/login`. El paso 7 se busca como `ACC-01.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/Ingresar.tsx:64` enviar (pantalla, en Ingresar)
2. `frontend/src/modules/empresas/api.ts:224` iniciarSesion (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/modules/empresas/rutas/rutas-empresas.ts:178` ruta POST /api/auth/login (ruta de la API)
5. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:113` iniciarSesion (servicio)
6. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:84` buscarPorEmail (servicio)
7. `backend/src/modules/empresas/dominio/claves.ts:62` verificarClave (dominio)
8. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
9. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
10. `backend/src/shared/middleware/autenticacion.ts:41` firmarToken (middleware)

#### ACC-02 Leer los datos del usuario con sesión

Pedido: `GET /api/auth/yo`. El paso 7 se busca como `ACC-02.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/Ingresar.tsx:64` enviar (pantalla, en Ingresar)
2. `frontend/src/modules/empresas/api.ts:299` obtenerUsuarioActual (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:241` ruta GET /api/auth/yo (ruta de la API)
6. `backend/src/modules/empresas/servicios/servicio-consentimiento.ts:58` yo (servicio)
7. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
8. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:219` tieneConsentimiento (servicio)
9. `backend/src/modules/empresas/servicios/servicio-empresas-pg.ts:46` sonUuids (servicio)
10. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)

#### ACC-03 Aceptar la política de datos

Pedido: `POST /api/auth/consentimiento`. El paso 7 se busca como `ACC-03.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/Consentimiento.tsx:47` aceptar (pantalla, en Consentimiento)
2. `frontend/src/modules/empresas/api.ts:311` aceptarConsentimiento (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:253` ruta POST /api/auth/consentimiento (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/servicios/servicio-consentimiento.ts:87` aceptar (servicio)
8. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### ACC-04 Pedir el enlace para recuperar la clave

Pedido: `POST /api/auth/recuperar-clave`. El paso 7 se busca como `ACC-04.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/RecuperarClave.tsx:30` enviar (pantalla, en RecuperarClave)
2. `frontend/src/modules/empresas/api.ts:267` recuperarClave (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/modules/empresas/rutas/rutas-empresas.ts:193` ruta POST /api/auth/recuperar-clave (ruta de la API)
5. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:169` recuperarClave (servicio)
6. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:84` buscarPorEmail (servicio)
7. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
8. `backend/src/modules/empresas/dominio/claves.ts:88` firmarTokenRestablecer (dominio)
9. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:297` enlace (servicio)
10. `backend/src/modules/empresas/servicios/correo.ts:66` enviarEnSegundoPlano (servicio)

#### ACC-05 Cambiar la clave con el enlace

Pedido: `POST /api/auth/restablecer-clave`. El paso 7 se busca como `ACC-05.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/RestablecerClave.tsx:39` enviar (pantalla, en RestablecerClave)
2. `frontend/src/modules/empresas/api.ts:280` restablecerClave (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/modules/empresas/rutas/rutas-empresas.ts:207` ruta POST /api/auth/restablecer-clave (ruta de la API)
5. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:249` restablecerClave (servicio)
6. `backend/src/modules/empresas/dominio/claves.ts:111` usuarioDelToken (dominio)
7. `backend/src/modules/empresas/dominio/claves.ts:30` hashearClave (dominio)
8. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
9. `backend/src/modules/empresas/dominio/claves.ts:128` tokenRestablecerValido (dominio)
10. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

### Usuarios de la empresa

Épica Gestión de empresas.

#### USU-01 Listar los usuarios de la empresa

Pedido: `GET /api/empresas/:id/usuarios`. El paso 7 se busca como `USU-01.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:66` cargar (pantalla, en UsuariosEmpresa)
2. `frontend/src/modules/empresas/api.ts:141` listarUsuarios (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:417` ruta GET /api/empresas/:id/usuarios (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
11. `backend/src/shared/http/paginacion.ts:47` leerPaginacion (apoyo HTTP)
12. `backend/src/modules/empresas/servicios/servicio-usuarios.ts:121` listar (servicio)
13. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
14. `backend/src/shared/http/paginacion.ts:65` paginar (apoyo HTTP)

#### USU-02 Crear un usuario de la empresa

Pedido: `POST /api/empresas/:id/usuarios`. El paso 7 se busca como `USU-02.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:88` crear (pantalla, en UsuariosEmpresa)
2. `frontend/src/modules/empresas/api.ts:154` crearUsuario (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:435` ruta POST /api/empresas/:id/usuarios (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
11. `backend/src/modules/empresas/servicios/servicio-usuarios.ts:151` crear (servicio)
12. `backend/src/modules/empleados/servicios/servicio-empleados-pg.ts:75` obtenerEmpleado (servicio)
13. `backend/src/modules/empleados/datos/filas.ts:48` aEmpleado (datos)
14. `backend/src/modules/empresas/dominio/claves.ts:44` hashInutilizable (dominio)
15. `backend/src/modules/empresas/dominio/claves.ts:30` hashearClave (dominio)
16. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
17. `backend/src/modules/empresas/servicios/servicio-usuarios.ts:99` verificarEmpresaActiva (servicio)
18. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
19. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)
20. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:216` enviarEnlaceCuentaNueva (servicio)
21. `backend/src/modules/empresas/dominio/claves.ts:88` firmarTokenRestablecer (dominio)
22. `backend/src/modules/empresas/servicios/servicio-autenticacion.ts:297` enlace (servicio)
23. `backend/src/modules/empresas/servicios/correo.ts:66` enviarEnSegundoPlano (servicio)

#### USU-03 Cambiar el rol o el estado de un usuario

Pedido: `PUT /api/empresas/:id/usuarios/:usuarioId`. El paso 7 se busca como `USU-03.07` entre corchetes.

1. `frontend/src/modules/empresas/paginas/UsuariosEmpresa.tsx:118` cambiar (pantalla, en UsuariosEmpresa)
2. `frontend/src/modules/empresas/api.ts:167` modificarUsuario (cliente de la API)
3. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
4. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware, llega por HTTP)
5. `backend/src/modules/empresas/rutas/rutas-empresas.ts:453` ruta PUT /api/empresas/:id/usuarios/:usuarioId (ruta de la API)
6. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
7. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
8. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
9. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
10. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
11. `backend/src/modules/empresas/servicios/servicio-usuarios.ts:209` modificar (servicio)
12. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
13. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
14. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### USU-04 Desactivar a un usuario

Pedido: `DELETE /api/empresas/:id/usuarios/:usuarioId`. El paso 7 se busca como `USU-04.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware)
2. `backend/src/modules/empresas/rutas/rutas-empresas.ts:468` ruta DELETE /api/empresas/:id/usuarios/:usuarioId (ruta de la API)
3. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)
4. `backend/src/modules/empresas/rutas/rutas-empresas.ts:53` empresaDeRuta (ruta)
5. `backend/src/shared/http/ids.ts:48` idDeRuta (apoyo HTTP)
6. `backend/src/shared/http/ids.ts:29` esUuid (apoyo HTTP)
7. `backend/src/shared/middleware/autenticacion.ts:169` verificarMismaEmpresa (middleware)
8. `backend/src/modules/empresas/servicios/servicio-usuarios.ts:209` modificar (servicio)
9. `backend/src/shared/db/transaccion.ts:29` enTransaccion (base de datos)
10. `backend/src/modules/empresas/datos/filas.ts:50` aUsuario (datos)
11. `backend/src/modules/empresas/datos/auditoria.ts:26` registrarAuditoria (datos)

#### USU-05 Consultar el registro de auditoría (sin implementar, responde 501)

Pedido: `GET /api/auditoria`. El paso 7 se busca como `USU-05.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/shared/middleware/autenticacion.ts:77` autenticar (middleware)
2. `backend/src/modules/empresas/rutas/rutas-empresas.ts:499` ruta GET /api/auditoria (ruta de la API)
3. `backend/src/shared/middleware/autenticacion.ts:139` requerirRol (middleware)

### Sistema

Común a todas las historias.

#### SIS-01 Comprobar que la API responde

Pedido: `GET /api/salud`. El paso 7 se busca como `SIS-01.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `frontend/src/shared/api/cliente.ts:144` obtenerSalud (sale el pedido HTTP (fetch))
2. `frontend/src/shared/api/cliente.ts:97` api (sale el pedido HTTP (fetch))
3. `backend/src/app.ts:134` ruta GET /api/salud (ruta de la API)

#### SIS-02 Entregar el contrato de la API

Pedido: `GET /api/openapi.json`. El paso 7 se busca como `SIS-02.07` entre corchetes.

Ninguna pantalla lo usa todavía; el recorrido empieza en la ruta.

1. `backend/src/app.ts:155` ruta GET /api/openapi.json (ruta de la API)
2. `backend/src/app.ts:55` cargarOpenApi (apoyo)
