# Sprint 1 — v1.0 MVP (semanas 3 y 4)

**Entrega: martes 6 de octubre de 2026.** A pedido de la profesora, este sprint une los antiguos
sprints 1, 2 y 3: todo el MVP se construye en dos semanas. Lo que quedaba después (las antiguas
Fases 2 y 3) pasa a la **iteración 2**, que se entrega en la semana 12.

**Objetivo del MVP:** el anticipo de prestaciones sociales de punta a punta. El empleado
solicita, el sistema valida y ajusta el monto, RRHH aprueba o rechaza, Tesorería confirma el
pago y cada actor recibe su aviso.

En GitHub: milestone **Sprint 1 — v1.0 MVP**.

## Historias y estado

Estado al 30 de septiembre de 2026.

| Issue | Historia                                                          | Responsable | Estado                             |
| ----- | ----------------------------------------------------------------- | ----------- | ---------------------------------- |
| #9    | CU-02 Autenticación con correo y contraseña                       | Marcel      | ✅ En `develop` (#16)              |
| #10   | CU-02 Registrar, modificar, desactivar y consultar empresas       | Marcel      | ✅ En `develop` (#17)              |
| #11   | CU-02 Usuarios y roles de la empresa                              | Marcel      | ✅ En `develop` (#18)              |
| #12   | CU-02 Consentimiento de datos y auditoría                         | Marcel      | ✅ En `develop` (#19)              |
| #14   | CU-01 Solicitud en borrador con planilla digital                  | Mario       | ✅ En `develop` (#28, #29)         |
| #21   | CU-01 Soportes y envío con procesamiento automático               | Mario       | ✅ En `develop` (#28, #29)         |
| #22   | CU-01 Bandeja de RRHH: aprobar o rechazar con instrucción de pago | Mario       | ✅ En `develop` (#28, #29)         |
| #23   | CU-01 Confirmación de pago e historial de solicitudes             | Mario       | ✅ En `develop` (#28, #29)         |
| #13   | CU-03 Registrar, modificar, desactivar y consultar empleados      | Miguel      | ⏳ Pendiente                       |
| #24   | CU-03 Cálculo de garantía y saldo disponible                      | Miguel      | ⏳ Pendiente — **bloquea la demo** |
| #25   | CU-04 Bandeja de avisos en la aplicación                          | José        | ⏳ Pendiente                       |
| #26   | CU-04 Correos asíncronos con reintentos                           | José        | ⏳ Pendiente                       |
| #27   | CU-04 Dashboard de solicitudes por estado y tipo                  | José        | ⏳ Pendiente                       |

## Ruta crítica para el 6 de octubre

1. **#24 (CU-03, saldo).** CU-01 usa el contrato de CU-03 para encontrar al empleado y su
   tope. Mientras CU-03 siga con el mock, la demo solo funciona con los empleados de prueba
   del mock. Cuando `ServicioEmpleadosPg` reemplace al mock en `dependencias.ts`, el flujo
   completo funciona con los datos del generador.
   CU-01 ya entrega `montosPorEmpleado` (pagado y comprometido reales) para ese cálculo.
2. **#25 (CU-04, avisos).** CU-01 ya publica los cinco eventos en el bus. Falta que CU-04
   cree los avisos según las reglas de cada empresa.
3. ~~Fusión en orden de los PR de CU-01: #20 → #28 → #29.~~ Hecho el 30 de septiembre.

## Iteración 2 (semanas 5 a 12, entrega v2.0)

| Sprint | Semanas | Objetivo                                                                         |
| ------ | ------- | -------------------------------------------------------------------------------- |
| 2      | 5–6     | Reembolso por jornada extendida, importación CSV, recálculo de saldos            |
| 3      | 7–8     | Reglas de destinatarios por empresa, reportes exportables, consulta de auditoría |
| 4      | 9–10    | Viáticos (si hay tiempo), recordatorios, 2FA, pruebas de carga y revisión OWASP  |
| 5      | 11–12   | Pruebas de usabilidad (SUS), correcciones, documentación final y presentación    |

Las semanas 13 a 16 quedan como holgura.
