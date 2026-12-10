# Gestión de notificaciones (CU-04)

**Responsable:** José Berroterán · **Revisión cruzada:** CU-02 Empresas

**Estado:** MVP implementado (RF-NOT-01 a RF-NOT-06, RF-REP-01) por Marcel Garavito (#45, #46, #47), con pruebas del dashboard de José (#49). El dashboard se quitó en el Sprint 2. Documentación completa en
[`docs/modulos/cu-04-notificaciones.md`](../../../../docs/modulos/cu-04-notificaciones.md).

Bandeja de avisos, cola y worker de correos y recordatorios. Dueño de `notificacion`.

- **Consume:** CU-02 (`listarReglas`, `listarUsuariosPorRol`), eventos de CU-01 (bus),
  CU-01 (`obtenerSolicitud`).
- **Ofrece:** `registrarSuscriptores(bus)`; no expone métodos a CU-01.
- Flujo de un evento (UC-04.1): recibir evento → resolver destinatarios con las reglas de la
  empresa → crear el aviso en la bandeja → encolar el correo en la cola `correos` (pg-boss).
  El worker (`backend/src/worker-correos.ts`; en producción corre dentro de la API) lo envía con
  hasta 3 reintentos.
- El envío nunca debe bloquear ni hacer fallar la operación que originó el evento (RNF-10).

| Entrega           | Alcance                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| v1.0 MVP (6 oct.) | Bandeja de avisos, correos asíncronos con reintentos, dashboard (RF-NOT-01 a RF-NOT-06, RF-REP-01) ✅ |
| v2.0 (3 nov.)     | Notificaciones de RRHH para todo el personal: crear, consultar, modificar y eliminar (Brief v1.1)     |
| Posterior         | Recordatorios de pendientes (RF-NOT-08), fecha por definir                                            |

### Sprint 2: notificaciones de RRHH al personal (Brief v1.1)

En el Brief v1.1 la épica **Gestión de notificaciones** son las notificaciones que RRHH envía a
todo el personal. Los avisos de cada solicitud siguen aquí, pero son parte de la épica de
solicitudes; y no hay reportes: el dashboard (`GET /reportes/dashboard`, `/reportes` en la web) se
quitó en el Sprint 2 y lo reemplaza «Consultar solicitudes» (`GET /solicitudes/totales`). En la web,
`/reportes` redirige a `/consultas`.

| Archivo                   | Qué hace                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `servicio-comunicados.ts` | Crear, listar (enviadas y recibidas), marcar leída, modificar y eliminar; auditoría |
| `rutas-comunicados.ts`    | `/comunicados`: RRHH crea, lista, modifica y elimina; todos ven y marcan las suyas  |

Tablas propias (migración 003): `comunicado` y `comunicado_lectura`.
