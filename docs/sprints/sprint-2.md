# Sprint 2 — v2.0 segunda entrega (16/10 al 03/11)

**Entrega: martes 3 de noviembre de 2026 (semana 8).** Es el segundo y último sprint del plan
del Brief v1.1: el Sprint 1 fue el MVP (23/09 al 06/10) y este sprint cierra la segunda entrega.

En GitHub: milestone **Sprint 2 — v2.0 (segunda entrega)**. En Trello:
[tablero del plan de trabajo](https://trello.com/b/qwdA9Ihg/alfa-plan-de-trabajo-equipo-1).

## Cómo se organizan el Brief, GitHub y Trello

| Brief v1.1                                    | GitHub                                   | Trello                                         |
| --------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| Épica (Gestión de solicitudes, …)             | Etiqueta con el mismo nombre             | Una lista por épica                            |
| Historia (Crear solicitud, …)                 | Un issue por historia, con sus criterios | Una etiqueta por historia                      |
| Tareas de cada historia (mínimo 11)           | Los criterios de aceptación del issue    | Una tarjeta por tarea, con responsable y fecha |
| Lo que no es de una épica (documentos, CI, …) | Issues con la etiqueta `transversal`     | Lista «Transversal»                            |

Cada tarjeta de Trello enlaza su issue, y cada issue enlaza el tablero. Una historia del Sprint 1
que no se entregó en el MVP lleva la etiqueta `sprint: arrastre` y pasa a este sprint.

## Las cuatro épicas, en orden de importancia

| Épica                     | Responsable      | Sprint 1 (MVP)                              | Sprint 2                                       |
| ------------------------- | ---------------- | ------------------------------------------- | ---------------------------------------------- |
| Gestión de solicitudes    | Mario Sánchez    | Crear solicitud · Aprobar solicitud         | Pagar solicitud · Consultar solicitudes        |
| Gestión de notificaciones | José Berroterán  | Crear notificación · Consultar notificación | Modificar notificación · Eliminar notificación |
| Gestión de empleados      | Miguel Goncalves | Registrar empleado · Consultar empleado     | Modificar empleado · Eliminar empleado         |
| Gestión de empresas       | Marcel Garavito  | Registrar empresa · Consultar empresa       | Modificar empresa · Eliminar empresa           |

- **Gestión de notificaciones** son las notificaciones que RRHH envía a todo el personal. Los
  avisos de cada solicitud (por ejemplo, el que recibe Tesorería cuando RRHH aprueba) son parte de
  la épica de solicitudes.
- **No hay reportes**: lo que necesita cada área son consultas de su épica. El antiguo
  «Dashboard» es ahora «Consultar solicitudes».
- **Acceso por rol**: el administrador de la plataforma solo gestiona empresas; RRHH consulta su
  empresa, pero no la crea, modifica ni elimina.

## Historias y estado

| Issue  | Historia                                       | Responsable | Estado                                                                                                                                     |
| ------ | ---------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| #63    | Pagar solicitud                                | Mario       | ✅ Cerrada el 17/10 (hecha en el MVP, #23). PR #85 suma la constancia en PDF, el recorrido con fechas y la exportación de pagos pendientes |
| #64    | Consultar solicitudes                          | Mario       | PR #81: totales con filtros y pantalla «Consultar solicitudes». PR #85: tiempos de respuesta y exportación a Excel                         |
| #65    | Crear notificación (arrastre)                  | José        | PR #80                                                                                                                                     |
| #66    | Consultar notificación (arrastre)              | José        | PR #80                                                                                                                                     |
| #67    | Modificar notificación                         | José        | PR #80                                                                                                                                     |
| #68    | Eliminar notificación                          | José        | PR #80                                                                                                                                     |
| #69    | Modificar empleado                             | Miguel      | Ya cumplida en el MVP (recálculo del saldo y auditoría, con pruebas); se cierra con #79                                                    |
| #70    | Eliminar empleado                              | Miguel      | PR #79: aviso de solicitudes en curso antes de la baja                                                                                     |
| #71    | Consultar empresa: RRHH solo consulta          | Marcel      | PR #78                                                                                                                                     |
| #72    | Modificar empresa                              | Marcel      | PR #78: ficha de la empresa y tipos de anticipo para el administrador                                                                      |
| #73    | Eliminar empresa                               | Marcel      | PR #78: baja confirmada con el nombre de la empresa                                                                                        |
| #74    | Documentar las variables del límite            | José        | Este PR de documentación                                                                                                                   |
| #75    | Pasar `develop` a `main` y verificar en Render | Mario       | Pendiente: después de fusionar los PR del sprint                                                                                           |
| #76    | Alinear la documentación con el Brief v1.1     | Mario       | Este PR de documentación                                                                                                                   |
| #77    | Revisión del Sprint 2 y demo                   | Todos       | 03/11                                                                                                                                      |
| #7, #8 | Verificaciones legales del Sprint 0            | Mario       | #7: RN-02 y RN-06 verificadas, RN-01 con dos puntos por confirmar ([verificación](../verificacion-lottt.md)); #8: pregunta para la empresa |
| #83    | Pruebas de punta a punta con un navegador real | Mario       | PR #84 (borrador): suite Playwright y job «Punta a punta» en el CI; 10 de 10 en local con todo el sprint junto                             |

**Orden para fusionar:** #78 y #79 (independientes), luego #80, #81 y #85 (los dos últimos
sobre la misma rama base), después este PR de documentación y por último #84 (sus pruebas
recorren todo lo anterior). Al final, la entrega `develop` → `main` (#75). Los cinco primeros y
#85 se probaron juntos en local: 921 pruebas de backend, 209 de frontend y 10 de punta a punta.

## Fechas

| Semana | Fechas         | Qué                                                                   |
| ------ | -------------- | --------------------------------------------------------------------- |
| 5      | 16/10          | Planificación del Sprint 2: historias, tareas en Trello e issues      |
| 5–7    | 16/10 al 31/10 | Desarrollo: cada historia con sus tareas, revisión cruzada de cada PR |
| 8      | 03/11          | Revisión del sprint: demo al cliente y a la profesora; retrospectiva  |

Revisión cruzada: Solicitudes ↔ Empleados y Empresas ↔ Notificaciones.
