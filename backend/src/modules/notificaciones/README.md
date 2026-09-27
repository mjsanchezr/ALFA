# CU-04 Gestión de notificaciones + reportes

**Responsable:** José Berroterán · **Revisión cruzada:** CU-02 Empresas

Bandeja de avisos, cola y worker de correos, recordatorios, dashboard y reportes. Dueño de
`notificacion`.

- **Consume:** CU-02 (`listarReglas`, `listarUsuariosPorRol`), eventos de CU-01 (bus),
  CU-01 (`obtenerSolicitud`).
- **Ofrece:** `registrarSuscriptores(bus)`; no expone métodos a CU-01.
- Flujo de un evento (UC-04.1): recibir evento → resolver destinatarios con las reglas de la
  empresa → crear el aviso en la bandeja → encolar el correo en la cola `correos` (pg-boss).
  El worker (`backend/src/worker.ts`) lo envía con hasta 3 reintentos.
- El envío nunca debe bloquear ni hacer fallar la operación que originó el evento (RNF-10).

| Sprint | Alcance                                                             |
| ------ | ------------------------------------------------------------------- |
| 2      | Bandeja de avisos (RF-NOT-01 a RF-NOT-05)                           |
| 3      | Correos asíncronos con reintentos, dashboard (RF-NOT-06, RF-REP-01) |
| 5      | Reglas por empresa, reportes exportables (RF-NOT-07, RF-REP-02)     |
| 6      | Recordatorios (RF-NOT-08)                                           |
