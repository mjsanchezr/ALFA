# CU-01 Gestión de solicitudes de anticipo

**Responsable:** Mario Sánchez · **Revisión cruzada:** CU-03 Empleados

Planilla digital, soportes, procesamiento automático, máquina de estados, aprobación,
instrucción y confirmación de pago. Dueño de `solicitud_anticipo`, `soporte_documental` e
`instruccion_pago`.

- **Consume:** CU-03 (`obtenerSaldo`, `recalcularSaldo`), CU-02 (tipos, roles, consentimiento, auditoría).
- **Publica eventos:** `solicitud_en_revision`, `solicitud_aprobada`, `solicitud_rechazada`,
  `solicitud_cancelada`, `pago_confirmado` (los consume CU-04).
- **Ofrece:** `ServicioSolicitudes` (`contrato.ts`) — montos pagados y comprometidos para el saldo.
- Está en la **ruta crítica**: trabaja contra los mocks de CU-02 y CU-03 desde el Sprint 1.

| Sprint | Alcance                                                                          |
| ------ | -------------------------------------------------------------------------------- |
| 1      | Solicitud en borrador (RF-SOL-01, RF-SOL-02)                                     |
| 2      | Procesamiento automático, soportes, bandeja de RRHH (RF-SOL-03 a RF-SOL-06)      |
| 3      | Instrucción y confirmación de pago, dashboard (RF-SOL-07 a RF-SOL-09, RF-REP-01) |
