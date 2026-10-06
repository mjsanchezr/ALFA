# CU-01 Gestión de solicitudes de anticipo

**Responsable:** Mario Sánchez · **Revisión cruzada:** CU-03 Empleados

Planilla digital, soportes cifrados, procesamiento automático, máquina de estados, aprobación
de RRHH, instrucción y confirmación de pago. Dueño de `solicitud_anticipo`,
`soporte_documental` e `instruccion_pago`.

**Estado:** MVP implementado (RF-SOL-01 a RF-SOL-09). Documentación completa en
[`docs/modulos/cu-01-solicitudes.md`](../../../../docs/modulos/cu-01-solicitudes.md).

- **Consume:** CU-03 (`obtenerEmpleado`, `obtenerSaldo`, `recalcularSaldo`), CU-02 (tipos,
  consentimiento, auditoría, empresa).
- **Publica eventos:** `solicitud_en_revision`, `solicitud_aprobada`, `solicitud_rechazada`,
  `solicitud_cancelada`, `pago_confirmado` (los consume CU-04).
- **Ofrece:** `ServicioSolicitudes` (`contrato.ts`), implementado en `ServicioSolicitudesPg`:
  `montosPorEmpleado` (CU-03), `obtenerSolicitud` y `resumenPorEstadoYTipo` (CU-04).

| Entrega           | Alcance                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| v1.0 MVP (6 oct.) | Borrador, soportes, procesamiento automático, bandeja de RRHH, instrucción y confirmación de pago, historial ✅ |
| v2.0 (3 nov.)     | Reembolso por jornada extendida (RF-SOL-10)                                                                     |
| Posterior         | Viáticos (RF-SOL-11), fecha por definir                                                                         |
