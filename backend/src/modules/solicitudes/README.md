# Gestión de solicitudes (CU-01)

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
| v2.0 (3 nov.)     | Pagar solicitud (hecha en el MVP) y Consultar solicitudes: totales con filtros (Brief v1.1)                     |
| Posterior         | Viáticos (RF-SOL-11), fecha por definir                                                                         |

### Sprint 2: Consultar solicitudes (Brief v1.1)

`GET /solicitudes/totales` devuelve cantidades y montos por estado y por tipo con los mismos
filtros de la lista (estado, tipo, empleado y fechas), para RRHH, Tesorería y Finanzas. Es lo que
antes era el dashboard de reportes; en la web es la pantalla «Consultar solicitudes» (`/consultas`).
Los avisos de cada solicitud (los que genera CU-04 con los eventos) son parte de esta épica.
