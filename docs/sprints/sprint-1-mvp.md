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

> **Actualización (15/10/2026):** con el Brief v1.1, los issues de este sprint se renombraron con
> la épica y la historia del Brief (por ejemplo, #14 es «[Gestión de solicitudes] Crear solicitud»).
> La tabla conserva los nombres originales.

Estado al 7 de octubre de 2026: **MVP completo, en `main` como v1.0 y desplegado en Render** (ver [MVP.md](../MVP.md) y el [guion de la demo](../guion-demo.md)).

| Issue | Historia                                                          | Responsable | Estado                                                         |
| ----- | ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------- |
| #9    | CU-02 Autenticación con correo y contraseña                       | Marcel      | ✅ En `main` (#16)                                             |
| #10   | CU-02 Registrar, modificar, desactivar y consultar empresas       | Marcel      | ✅ En `main` (#17)                                             |
| #11   | CU-02 Usuarios y roles de la empresa                              | Marcel      | ✅ En `main` (#18)                                             |
| #12   | CU-02 Consentimiento de datos y auditoría                         | Marcel      | ✅ En `main` (#19)                                             |
| #14   | CU-01 Solicitud en borrador con planilla digital                  | Mario       | ✅ En `main` (#28, #29)                                        |
| #21   | CU-01 Soportes y envío con procesamiento automático               | Mario       | ✅ En `main` (#28, #29)                                        |
| #22   | CU-01 Bandeja de RRHH: aprobar o rechazar con instrucción de pago | Mario       | ✅ En `main` (#28, #29)                                        |
| #23   | CU-01 Confirmación de pago e historial de solicitudes             | Mario       | ✅ En `main` (#28, #29)                                        |
| #13   | CU-03 Registrar, modificar, desactivar y consultar empleados      | Miguel      | ✅ En `main` (#48, Marcel); pruebas de la API de Miguel en #49 |
| #24   | CU-03 Cálculo de garantía y saldo disponible                      | Miguel      | ✅ En `main` (#44, Marcel)                                     |
| #25   | CU-04 Bandeja de avisos en la aplicación                          | José        | ✅ En `main` (#45, Marcel)                                     |
| #26   | CU-04 Correos asíncronos con reintentos                           | José        | ✅ En `main` (#46, Marcel)                                     |
| #27   | CU-04 Dashboard de solicitudes por estado y tipo                  | José        | ✅ En `main` (#47, Marcel); pruebas de José en #49             |

Los PR de Miguel (#31, #32, #43) y de José (#33, #34, #35) no se aprobaron: Marcel rehízo esas
historias (#44 a #48) y se cerraron con una revisión que explica qué hicieron bien. Sus pruebas de
la API que sí funcionaban contra la versión final quedaron en `develop` con su autoría (#49).

## Ruta crítica para el 6 de octubre (cerrada)

- ~~CU-03 real en `dependencias.ts` (#24)~~: `ServicioEmpleadosPg` reemplazó al mock (#44).
- ~~Avisos según las reglas de cada empresa (#25)~~: #45.
- ~~Dashboard con `resumenPorEstadoYTipo` (#27)~~: #47.
- ~~Fusión en orden de los PR de CU-01~~: 30 de septiembre.
- Actualización en tiempo real y despliegue en Render: #50. Entrega `develop` → `main`: #51 (`v1.0`).

## Después de la entrega (7 de octubre)

| PR       | Qué                                                                                                            |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| #52, #53 | `MVP.md`: guía del MVP en producción (usuarios por rol, enlaces y cómo está todo conectado)                    |
| #54      | Hotfix del diseño: logo, inicio de sesión como entrada única, barra lateral por rol y responsive sin desbordes |
| #55, #56 | El rediseño en `develop` y una prueba de inicio de sesión que fallaba a veces                                  |
| #57      | La misma prueba, como hotfix en `main`                                                                         |
| #58      | `main` fusionado en `develop`: `develop` queda igual o adelantado respecto de `main`                           |

## Iteración 2 (semanas 5 a 8, entrega v2.0 el 3 de noviembre)

> **Reemplazado (15/10/2026):** el Brief v1.1 dejó un solo Sprint 2 (16/10 al 03/11) con dos
> historias por épica. El plan vigente está en [sprint-2.md](sprint-2.md); lo de abajo es el plan
> anterior, como referencia.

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
