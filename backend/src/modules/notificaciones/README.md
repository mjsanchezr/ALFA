# CU-04 Gestión de notificaciones + reportes

**Responsable:** José Berroterán · **Revisión cruzada:** CU-02 Empresas

**Estado:** MVP implementado (RF-NOT-01 a RF-NOT-06, RF-REP-01) por Marcel Garavito (#45, #46, #47), con pruebas del dashboard de José (#49). Documentación completa en
[`docs/modulos/cu-04-notificaciones.md`](../../../../docs/modulos/cu-04-notificaciones.md).

Bandeja de avisos, cola y worker de correos, recordatorios, dashboard y reportes. Dueño de
`notificacion`.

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
| v2.0 (3 nov.)     | Reglas por empresa y reportes exportables (RF-NOT-07, RF-REP-02)                                      |
| Posterior         | Recordatorios de pendientes (RF-NOT-08), fecha por definir                                            |
