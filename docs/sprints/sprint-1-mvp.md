# Sprint 1 — v1.0 MVP (semanas 3 y 4)

**Entrega: martes 6 de octubre de 2026.** A pedido de la profesora, este sprint une los antiguos
sprints 1, 2 y 3: todo el MVP se construye en dos semanas. Lo que quedaba después (las antiguas
Fases 2 y 3) pasa a la **iteración 2**, que se entrega el 3 de noviembre (semana 8), y a las
entregas siguientes, todavía por definir.

**Objetivo del MVP:** el anticipo de prestaciones sociales de punta a punta. El empleado
solicita, el sistema valida y ajusta el monto, RRHH aprueba o rechaza, Tesorería confirma el
pago y cada actor recibe su aviso.

En GitHub: milestone **Sprint 1 — v1.0 MVP**.

## Historias y estado

Estado al 5 de octubre de 2026.

| Issue | Historia                                                          | Responsable | Estado                                                           |
| ----- | ----------------------------------------------------------------- | ----------- | ---------------------------------------------------------------- |
| #9    | CU-02 Autenticación con correo y contraseña                       | Marcel      | ✅ En `develop` (#16)                                            |
| #10   | CU-02 Registrar, modificar, desactivar y consultar empresas       | Marcel      | ✅ En `develop` (#17)                                            |
| #11   | CU-02 Usuarios y roles de la empresa                              | Marcel      | ✅ En `develop` (#18)                                            |
| #12   | CU-02 Consentimiento de datos y auditoría                         | Marcel      | ✅ En `develop` (#19)                                            |
| #14   | CU-01 Solicitud en borrador con planilla digital                  | Mario       | ✅ En `develop` (#28, #29)                                       |
| #21   | CU-01 Soportes y envío con procesamiento automático               | Mario       | ✅ En `develop` (#28, #29)                                       |
| #22   | CU-01 Bandeja de RRHH: aprobar o rechazar con instrucción de pago | Mario       | ✅ En `develop` (#28, #29)                                       |
| #23   | CU-01 Confirmación de pago e historial de solicitudes             | Mario       | ✅ En `develop` (#28, #29)                                       |
| #13   | CU-03 Registrar, modificar, desactivar y consultar empleados      | Miguel      | 🔁 PR #32, con cambios pedidos                                   |
| #24   | CU-03 Cálculo de garantía y saldo disponible                      | Miguel      | 🔁 PR #31, con cambios pedidos — **bloquea la demo**             |
| #25   | CU-04 Bandeja de avisos en la aplicación                          | José        | 🔁 PR #33, con cambios pedidos                                   |
| #26   | CU-04 Correos asíncronos con reintentos                           | José        | 🔁 PR #34 (depende de #33), con cambios pedidos                  |
| #27   | CU-04 Dashboard de solicitudes por estado y tipo                  | José        | 🔁 PR #35, con cambios pedidos; CU-01 ya ofrece el resumen (#37) |

Cada revisión de los PR con cambios pedidos dice qué falta y trae un prompt para pedirle ayuda a la IA. Los errores que más se repitieron están en
[la guía de desarrollo](../guia-de-desarrollo.md#antes-de-pedir-revisión).

## Ruta crítica para el 6 de octubre

1. **#24 (CU-03, saldo).** CU-01 usa el contrato de CU-03 para encontrar al empleado y su
   tope. Mientras CU-03 siga con el mock, la demo solo funciona con los empleados de prueba
   del mock. Cuando `ServicioEmpleadosPg` reemplace al mock en `dependencias.ts`, el flujo
   completo funciona con los datos del generador.
   CU-01 ya entrega `montosPorEmpleado` (pagado y comprometido reales) para ese cálculo.
2. **#25 (CU-04, avisos).** CU-01 ya publica los cinco eventos en el bus. Falta que CU-04
   cree los avisos según las reglas de cada empresa.
3. **#27 (CU-04, dashboard).** Debe leer los datos con `deps.solicitudes.resumenPorEstadoYTipo`
   (#37), tomar la empresa del token y responder como pide el esquema `Dashboard` del OpenAPI.
4. ~~Fusión en orden de los PR de CU-01: #20 → #28 → #29.~~ Hecho el 30 de septiembre.

## Iteración 2 (semanas 5 a 8, entrega v2.0 el 3 de noviembre)

La segunda entrega del plan de evaluación es en la semana 8, así que la iteración 2 tiene dos
sprints:

| Sprint | Semanas | Fechas         | Objetivo                                                                                            |
| ------ | ------- | -------------- | --------------------------------------------------------------------------------------------------- |
| 2      | 5–6     | 07/10 al 20/10 | Cerrar lo que falte del MVP, reembolso por jornada extendida, importación CSV y recálculo de saldos |
| 3      | 7–8     | 21/10 al 03/11 | Aprobadores y destinatarios por empresa, reportes exportables y consulta de auditoría (v2.0)        |

Ojo con la capacidad: la revisión del Brief es en la semana 5 y el primer examen el 22 de octubre.

**Para las entregas siguientes** (tercera a quinta, semanas 9 a 14, contenido por definir):
viáticos, recordatorios, 2FA, pruebas de carga, revisión OWASP, pruebas de usabilidad (SUS) y
documentación final.
