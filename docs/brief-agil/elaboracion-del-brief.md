# Elaboración del Brief de ALFA

**Equipo 1** · Mario Sánchez, Miguel Goncalves, José Berroterán y Marcel Garavito
**Ingeniería de Software · Universidad Católica Andrés Bello** · Octubre de 2026

Este documento explica **cómo y por qué** se construyó el Brief de ALFA (versión 1.0, 5 de
octubre de 2026). Tiene dos propósitos:

1. **Dejar constancia académica** del método: qué pide cada sección, en qué teoría se apoya,
   qué decisiones tomamos y de dónde sale cada dato.
2. **Servir de guía de estudio** para que los cuatro integrantes puedan defender el brief con
   seguridad y entender el proyecto a fondo (sección 9 en adelante).

> **Versión vigente: 1.1 (15 de octubre de 2026).** Las secciones 4 a 8 explican cómo se hizo la
> versión 1.0; lo que cambió en la 1.1, con las observaciones de la profesora, está justo abajo.

## Versión 1.1: qué cambió y por qué

| Sección       | Versión 1.1                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Necesidad     | Una meta por épica, en orden de importancia. El entregable de cada meta **es la épica**: Gestión de solicitudes, Gestión de notificaciones, Gestión de empleados y Gestión de empresas   |
| Backlog       | Las mismas cuatro épicas encabezan el mapa (trazabilidad). **Dos sprints** y **dos historias por épica en cada sprint**: 16 historias de dos palabras, como un verbo (_Crear solicitud_) |
| Restricciones | Solo del producto. Se agregó «Acceso por rol»: el administrador de la plataforma solo gestiona empresas; RRHH consulta su empresa, pero no la crea, modifica ni elimina                  |
| Calidad       | Cuatro rangos con las palabras del cliente (la profesora los aprobó)                                                                                                                     |
| Plan          | La primera iteración (Sprint 1) por historia, con responsable y fechas. Cada historia tiene al menos 11 tareas en Trello                                                                 |

Dos decisiones que hay que saber defender:

- **Gestión de notificaciones** son las notificaciones que RRHH envía a todo el personal (crear,
  consultar, modificar y eliminar). Los avisos de cada solicitud son parte de la épica de solicitudes.
- **No hay reportes como entregable:** cada área obtiene lo que necesita con las consultas de su
  épica (por ejemplo, Finanzas con «Consultar solicitudes»).

![User Story Map de ALFA, versión 1.1](user-story-map-v1-1.png)

| Épica                     | Sprint 1 (MVP, 23/09 al 06/10)              | Sprint 2 (16/10 al 03/11)                      |
| ------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Gestión de solicitudes    | Crear solicitud · Aprobar solicitud         | Pagar solicitud · Consultar solicitudes        |
| Gestión de notificaciones | Crear notificación · Consultar notificación | Modificar notificación · Eliminar notificación |
| Gestión de empleados      | Registrar empleado · Consultar empleado     | Modificar empleado · Eliminar empleado         |
| Gestión de empresas       | Registrar empresa · Consultar empresa       | Modificar empresa · Eliminar empresa           |

![Tablero de la primera iteración, versión 1.1](plan-sprint-1-v1-1.png)

Cómo se sigue el trabajo: cada historia es un issue de GitHub (con la etiqueta de su épica) y sus
tareas son tarjetas del [tablero de Trello](https://trello.com/b/qwdA9Ihg/alfa-plan-de-trabajo-equipo-1),
cada una con responsable y fecha. El detalle del Sprint 2 está en
[docs/sprints/sprint-2.md](../sprints/sprint-2.md).

> El brief está en `docs/Brief/Brief ALFA - Equipo 1 v1.0.docx` (y su PDF). Como todos los
> documentos de Word del curso, **no se sube a GitHub**: pídeselo a Mario si no lo tienes. Las
> imágenes del brief sí están aquí, en esta carpeta.

## Contenido

1. [Qué es un brief y para qué sirve](#1-qué-es-un-brief-y-para-qué-sirve)
2. [Fuentes y método de trabajo](#2-fuentes-y-método-de-trabajo)
3. [Partes formales del documento](#3-partes-formales-del-documento)
4. [Sección 1 — Necesidad (mapa de impacto)](#4-sección-1--necesidad-mapa-de-impacto)
5. [Sección 2 — Backlog (User Story Map)](#5-sección-2--backlog-user-story-map)
6. [Sección 3 — Restricciones](#6-sección-3--restricciones)
7. [Sección 4 — Rangos de calidad](#7-sección-4--rangos-de-calidad)
8. [Sección 5 — Plan de trabajo de la primera iteración](#8-sección-5--plan-de-trabajo-de-la-primera-iteración)
9. [Guía de estudio: lo que todos deben dominar](#9-guía-de-estudio-lo-que-todos-deben-dominar)
10. [Preguntas probables y cómo responderlas](#10-preguntas-probables-y-cómo-responderlas)
11. [Qué defiende cada integrante](#11-qué-defiende-cada-integrante)
12. [Glosario](#12-glosario)
13. [Lista de verificación antes de presentar](#13-lista-de-verificación-antes-de-presentar)
14. [Referencias](#14-referencias)

---

## 1. Qué es un brief y para qué sirve

Según la guía de la profesora (_Cómo se elabora el Brief_, v10), el brief es el **acuerdo
escrito entre el cliente y el equipo de desarrollo** sobre lo que se va a construir. Funciona
como una "orden de pedido": deja constancia de lo solicitado para que después no se reclame que
no se hizo lo acordado. En otros medios se le llama _solicitud_ u _oferta_.

Sus características, tal como las define la guía:

| Característica                                | Qué significa para nosotros                                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Es un **artefacto**                           | Una pieza de información que genera el proceso de desarrollo, igual que el diseño o el código. Por eso tiene nombre, versión, histórico y tabla de contenidos.      |
| Está escrito en **lenguaje de negocio**       | No es técnico. Por eso en el brief no aparecen JWT, PostgreSQL ni cifrado AES: se habla de "sesión que se cierra sola", "datos protegidos" o "documentos cifrados". |
| Se elabora **en colaboración** con el cliente | Por eso sale del levantamiento de información con la empresa de validación.                                                                                         |
| Registra la **necesidad** y el **backlog**    | Son las dos secciones centrales; las demás (restricciones, calidad y plan) acotan cómo se construye.                                                                |
| Permite **proponer un costo**                 | El alcance (backlog y releases), las restricciones y el plan son la base para estimar esfuerzo y tiempo.                                                            |

El brief **no reemplaza** a la Especificación de Requisitos ni al Documento de Arquitectura:
los resume en lenguaje de negocio. Cuando la profesora pregunte por un detalle técnico, la
respuesta está en esos documentos (y en el repositorio).

## 2. Fuentes y método de trabajo

| Fuente                                                                                             | Qué aportó                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plantilla **Brief Ágil v2.0** (M7)                                                                 | La estructura obligatoria: portada, histórico, tabla de contenidos, introducción y las cinco secciones. Se rellenó la plantilla original, sin cambiar su formato.               |
| Guía **Cómo se elabora el Brief v10**                                                              | Qué va en cada sección, los ejemplos de la profesora y las reglas formales (versión 1.0, lenguaje de negocio, Trello sin permisos de acceso).                                   |
| **Brief del Equipo 11** (nota máxima, otro proyecto)                                               | Referencia de nivel y presentación: matriz de impacto en tabla, User Story Map con la línea de la iteración, viñetas para restricciones y calidad, y plan con enlace de Trello. |
| **Levantamiento de información** con la empresa de validación (Anexo A del documento del proyecto) | Toda la necesidad: el proceso actual por correo, más de dos semanas, rechazos por presupuesto, áreas que participan, alto volumen, WinLedger, ISO, computador y celular.        |
| **Brief v3.1, Especificación de Requisitos y Documento de Arquitectura** (`docs/proyecto-alfa.md`) | Actores, casos de uso, reglas de negocio (RN), requerimientos funcionales (RF) y no funcionales (RNF), cronograma y alcance.                                                    |
| **Repositorio y GitHub**                                                                           | El plan real de la primera iteración: historias, responsables y fechas.                                                                                                         |

**Método.** Primero se definieron las metas de negocio a partir de los problemas del
levantamiento. Para cada meta se preguntó **quién** tiene que cambiar su forma de trabajar,
**cómo** debe cambiar y **qué** le entrega ALFA (mapa de impacto). Los entregables se
convirtieron en historias de usuario, ordenadas según el recorrido de un anticipo y cortadas en
releases (User Story Map). Por último se tradujeron las restricciones y los RNF a lenguaje de
negocio, y se armó el plan de la primera iteración con las tareas reales del equipo.

Cada afirmación del brief se puede rastrear hasta un RF, una RN, un RNF o una respuesta del
levantamiento: las tablas de trazabilidad de las secciones 4 a 7 de esta guía lo muestran.

## 3. Partes formales del documento

La guía de la profesora exige que todo artefacto tenga estas partes; así se resolvió cada una:

| Parte                       | Cómo quedó en el brief                                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre y logo**           | "ALFA — Adelanto de Liquidez Fácil y Anticipado", con el logo de la UCAB que trae la plantilla. La portada agrega el equipo, los integrantes, la materia y la fecha.                                          |
| **Versión**                 | **1.0**, como indica la guía ("por lo pronto nosotros colocaremos versión 1.0"). Es la primera versión de este artefacto; no hay que confundirla con la versión 3.1 de los documentos del proyecto.           |
| **Encabezado**              | En todas las páginas: nombre del documento (Brief), nombre del sistema (ALFA), versión (1.0) y fecha (05/10/2026), igual que se versiona el código.                                                           |
| **Histórico de revisiones** | Una fila por versión, con fecha, número, descripción precisa del cambio y autores. La versión 1.0 la firman los cuatro integrantes. Cada corrección futura de la profesora genera una fila nueva (1.1, 1.2…). |
| **Tabla de contenidos**     | El campo automático de Word, actualizado con los números de página reales. Si se edita el documento, se actualiza con clic derecho → _Actualizar campos_.                                                     |
| **Introducción**            | La que trae la plantilla, con el nombre del sistema. Se le agregó un párrafo breve que explica qué es ALFA, para que el lector entienda el contexto antes de la matriz.                                       |
| **Texto de ayuda**          | Se eliminó todo el texto en corchetes de la plantilla (estilo _InfoBlue_), como pide la guía.                                                                                                                 |

---

## 4. Sección 1 — Necesidad (mapa de impacto)

### 4.1 Qué pide la plantilla

"En este apartado se muestra la Matriz de Impacto." La guía explica que aquí se registran las
necesidades identificadas con el cliente mediante un **mapa de impacto**, con cuatro columnas:
**Meta, Personas, Impacto y Entregable**.

### 4.2 Fundamento: Impact Mapping

El mapa de impacto (Adzic, 2012) es una técnica de planificación estratégica que conecta lo que
se construye con el objetivo de negocio. Responde cuatro preguntas, de izquierda a derecha:

| Columna        | Pregunta  | Qué se escribe                                                    | Error frecuente                                                              |
| -------------- | --------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Meta**       | ¿Por qué? | El objetivo de negocio, idealmente medible.                       | Escribir una funcionalidad ("Registrar solicitudes") en vez de un resultado. |
| **Personas**   | ¿Quién?   | Los actores cuyo comportamiento debe cambiar para lograr la meta. | Poner "el sistema" como persona.                                             |
| **Impacto**    | ¿Cómo?    | El **cambio de comportamiento** esperado en esa persona.          | Repetir el entregable con otras palabras.                                    |
| **Entregable** | ¿Qué?     | Lo que el software le da a esa persona para producir el impacto.  | Detallar demasiado: el detalle va en el backlog.                             |

La idea clave: **no se construye una funcionalidad porque sí, sino porque produce un cambio de
comportamiento que acerca a una meta del negocio.** Si un entregable no se conecta con ninguna
meta, sobra.

### 4.3 Cómo se construyó la de ALFA

Las cuatro metas salen directamente de los problemas del levantamiento:

| Problema detectado en el levantamiento                                                                       | Meta del brief                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Solicitudes por correo, planilla física y más de dos semanas hasta el pago                                   | **Que el empleado obtenga su anticipo de ley sin papeles ni correos**                                 |
| El rechazo más común es por requisitos incompletos (el presupuesto); los montos deben respetar el tope legal | **Que ninguna solicitud se pierda ni se rechace por requisitos incompletos o montos fuera de la ley** |
| Varias áreas participan y cada una se entera del avance por su cuenta                                        | **Que cada área se entere a tiempo y actúe cuando le toca**                                           |
| Empresas grandes y pymes con áreas distintas; política de datos basada en ISO                                | **Que cada empresa use ALFA con sus propias reglas y con sus datos protegidos**                       |

Las personas son los actores del sistema: Empleado, Administrador de RRHH, Tesorería /
Administración y Finanzas / Gerencia. El **Administrador de la plataforma no aparece**: es un rol
interno de ALFA (da de alta a las empresas) y no un actor de la empresa cliente. Por la misma
razón la profesora pidió quitarlo del diagrama de casos de uso inicial.

Los impactos están redactados como **conductas** ("recibe solicitudes completas y decide en
días, no en semanas"), no como funciones. Los entregables son las funcionalidades que después se
detallan en el backlog.

### 4.4 Trazabilidad: entregables → requerimientos

| Entregable de la matriz                                    | Requerimientos y reglas                   | Épica        |
| ---------------------------------------------------------- | ----------------------------------------- | ------------ |
| Solicitud con planilla digital                             | RF-SOL-01                                 | CU-01        |
| Consulta del saldo disponible                              | RF-SOL-02, RF-EML-04                      | CU-01, CU-03 |
| Seguimiento e historial de solicitudes                     | RF-SOL-09                                 | CU-01        |
| Bandeja de solicitudes por revisar                         | RF-SOL-06                                 | CU-01        |
| Aprobación o rechazo con motivo                            | RF-SOL-06, RN-08                          | CU-01        |
| Instrucción de pago                                        | RF-SOL-07, RN-09                          | CU-01        |
| Confirmación del pago                                      | RF-SOL-08                                 | CU-01        |
| Validación automática de la causal y del presupuesto       | RF-SOL-03, RF-SOL-04, RN-06, RN-07        | CU-01        |
| Ajuste automático del monto al disponible                  | RF-SOL-02, RN-03, RN-04                   | CU-01        |
| Gestión de empleados                                       | RF-EML-01, RF-EML-05                      | CU-03        |
| Cálculo de la garantía y del saldo disponible              | RF-EML-02, RF-EML-03, RN-01, RN-02, RN-03 | CU-03        |
| Aviso de solicitud por revisar                             | RF-NOT-01                                 | CU-04        |
| Aviso de solicitud aprobada                                | RF-NOT-02                                 | CU-04        |
| Avisos de aprobación y de pago (Finanzas / Gerencia)       | RF-NOT-02, RF-NOT-04                      | CU-04        |
| Dashboard y reportes                                       | RF-REP-01, RF-REP-02                      | CU-04        |
| Avisos por correo y en la aplicación (Empleado)            | RF-NOT-02 a RF-NOT-06                     | CU-04        |
| Gestión de la empresa: tipos de anticipo, usuarios y roles | RF-EMR-01, RF-EMR-02, RF-EMR-03           | CU-02        |
| Configuración de aprobadores y avisos                      | RF-EMR-07, RF-NOT-07, RN-10               | CU-02, CU-04 |
| Acceso seguro y consentimiento de datos                    | RF-EMR-04, RF-EMR-05, RN-13               | CU-02        |

---

## 5. Sección 2 — Backlog (User Story Map)

### 5.1 Qué pide la plantilla

"En este apartado se muestra el User Story Map." La guía de la profesora pide usar el **mapa de
historias de usuario destacando sus releases** (en su ejemplo, R1 y R2).

### 5.2 Fundamento: User Story Mapping

El mapa de historias de usuario (Patton, 2014) organiza el backlog en dos dimensiones:

- **Horizontal: la columna vertebral (_backbone_).** Las actividades que hace el usuario, en el
  orden en que las cuenta ("primero configura, después registra, después solicita…"). Cuenta la
  historia completa del producto de izquierda a derecha.
- **Vertical: las historias de usuario.** Debajo de cada actividad, las historias que la hacen
  posible, de la más necesaria (arriba) a la menos necesaria (abajo).
- **Líneas de release.** Cortes horizontales que separan lo que entra en cada entrega. El primer
  corte debe formar un **esqueleto que camina** (_walking skeleton_): lo mínimo para recorrer
  **todo** el flujo de punta a punta, aunque sea de forma sencilla.
- **Color por rol.** Cada tarjeta lleva el color del rol que realiza la historia, con una leyenda
  al pie. Así se ve de un vistazo qué le toca a cada persona de la matriz de impacto y si algún
  rol se queda sin historias en una entrega.

La ventaja frente a un backlog plano es que se ve el producto completo. Así es fácil comprobar
que el MVP no deja huecos (por ejemplo, poder solicitar pero no poder pagar).

### 5.3 El mapa de ALFA

![User Story Map de ALFA](user-story-map.png)

- **Columna vertebral.** Cinco actividades del recorrido de un anticipo: _Configurar la
  empresa → Registrar empleados → Solicitar el anticipo → Revisar, decidir y pagar → Avisar e
  informar_. Cada una indica su épica, que corresponde a un caso de uso inicial (CU-01 a CU-04).
- **R1 — MVP (versión 1.0, 6 de octubre de 2026).** Es el esqueleto que camina: con R1 un
  anticipo de prestaciones sociales recorre todo el proceso, de la solicitud al pago, con los
  avisos a cada área. Son las historias _Must_ de la Fase 1 de la Especificación.
- **R2 — Iteración 2 (versión 2.0, semana 8, 3 de noviembre de 2026).** Coincide con la segunda
  entrega del proyecto en el plan de evaluación:
  - jornada extendida;
  - importación CSV y recálculo de saldos;
  - aprobadores y destinatarios de avisos por empresa;
  - consulta de la auditoría;
  - reportes exportables.
- **R3 — Entregas siguientes (por definir).** Lo que no cabe en la semana 8 y se repartirá entre
  la tercera, la cuarta y la quinta entrega: viáticos, verificación en dos pasos y recordatorios
  de pendientes.

  La columna "Revisar, decidir y pagar" no tiene historias en R2 ni en R3, porque ese flujo queda
  completo en el MVP.

- **Los colores** muestran quién realiza cada historia: Empleado (azul), Administrador de RRHH
  (verde), Tesorería / Administración (naranja), Finanzas / Gerencia (morado), Administrador de la
  plataforma (turquesa), todos los usuarios (amarillo) y lo que ALFA hace solo (gris). El
  Administrador de la plataforma aparece solo en "Registrar la empresa cliente": es un rol interno,
  por eso no está en la matriz de impacto.

Los títulos de las historias están en lenguaje del usuario. La forma completa ("Como
_empleado_, quiero _ver el monto aprobable antes de enviar_, para _saber cuánto voy a recibir_")
y sus criterios de aceptación están en los issues de GitHub y en la Especificación de Requisitos.

### 5.4 Por qué los releases quedaron así

La profesora pidió entregar el **MVP en dos semanas** (6 de octubre), uniendo los antiguos
sprints 1, 2 y 3, y juntar el resto en una segunda iteración. Según el plan de evaluación, la
segunda entrega del proyecto es en la **semana 8** (3 de noviembre), así que R2 se acotó a lo que
cabe en cuatro semanas. Lo demás quedó en **R3**, sin fecha todavía: se repartirá entre las
entregas tercera a quinta cuando el equipo las planifique. La prioridad del cliente
(levantamiento) confirma el orden: primero prestaciones sociales, después jornada extendida y
viáticos.

---

## 6. Sección 3 — Restricciones

### 6.1 Qué pide la plantilla

"Reflejar cualquier restricción del producto/sistema", por ejemplo de alcance geográfico o de
uso. La guía insiste en que pueden ser varias.

### 6.2 Fundamento

Una **restricción** es una condición impuesta que **limita las opciones de solución**: no
describe lo que el sistema hace (eso es un requisito funcional) ni qué tan bien lo hace (eso es
un rango de calidad), sino **dentro de qué límites** se construye. Las restricciones vienen del
negocio, la ley, el presupuesto, el tiempo o la tecnología, y es importante escribirlas porque
**acotan el alcance acordado con el cliente**: lo que queda fuera del brief no se puede reclamar
después.

### 6.3 Las restricciones de ALFA y su origen

| Restricción                                                                                        | Por qué existe (fuente)                                                                                                                             |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Solo empresas venezolanas con nómina formal; cálculos según la LOTTT (Arts. 142 y 144)             | Las reglas RN-01, RN-02 y RN-06 se basan en la ley venezolana.                                                                                      |
| ALFA no mueve dinero                                                                               | Decisión de arquitectura: evita la regulación financiera y el riesgo de custodiar fondos. RN-09: la empresa paga por su contabilidad o fideicomiso. |
| Solo el anticipo de prestaciones en la primera versión; alimentación, vacaciones y préstamos fuera | La prioridad del cliente; RN-11 y RN-12; el alcance de la sección 7.2. El beneficio de alimentación no admite anticipo (levantamiento).             |
| Sin integración automática con la nómina                                                           | Fuera del alcance académico; se usa carga por CSV (RF-EML-05).                                                                                      |
| Solo por navegador web, sin app nativa                                                             | Fuera del alcance; responsive para computador y celular (RNF-07).                                                                                   |
| Español y dos decimales en la moneda de cada empresa                                               | RNF-13.                                                                                                                                             |
| Revisión humana de los soportes                                                                    | Fuera del alcance: verificación automática con OCR. RRHH revisa el presupuesto (UC-01.3).                                                           |
| Datos simulados                                                                                    | Supuestos del proyecto: no se usan datos reales de empleados.                                                                                       |
| Un semestre y un equipo de cuatro estudiantes que trabajan                                         | Supuestos y cronograma; se prioriza con MoSCoW para proteger el MVP.                                                                                |
| Herramientas sin costo de licencia                                                                 | Restricción de presupuesto (también aparece en el ejemplo de la profesora).                                                                         |

---

## 7. Sección 4 — Rangos de calidad

### 7.1 Qué pide la plantilla

"Definir rangos de calidad en relación al desempeño, robustez, tolerancia a fallas, usabilidad
y otras características." La guía aclara que son características que **no implican
funcionalidad** y que conviene identificarlas temprano, porque **incluirlas después es muy
costoso**. En el ejemplo de la profesora se escriben en lenguaje del cliente ("Que le sea fácil
y entendible a todos").

### 7.2 Fundamento

Los rangos de calidad son **requisitos no funcionales** o atributos de calidad: describen
**qué tan bien** hace el sistema lo que hace. La norma ISO/IEC 25010 los organiza en
características como eficiencia de desempeño, usabilidad, fiabilidad, seguridad, compatibilidad,
mantenibilidad y portabilidad.

Para que un rango sea útil debe ser **verificable**: "rápido" no se puede comprobar, "menos de
medio segundo en 95 de cada 100 operaciones" sí. Por eso cada rango del brief está escrito en
lenguaje del cliente **y** con un número que se puede medir. Así se cumple el estilo de la
profesora y, a la vez, cada rango es comprobable.

### 7.3 Los rangos de ALFA y su origen

| Rango (brief)                                                                             | Característica ISO/IEC 25010             | RNF                    | De dónde sale el número                                                                                                |
| ----------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Fácil de usar: solicitud en menos de 5 minutos; SUS de 68 o más                           | Usabilidad                               | RNF-06                 | 68 es el puntaje SUS promedio de referencia (Sauro, 2011): por encima, la usabilidad es mejor que la media.            |
| En computador y en celular                                                                | Compatibilidad / portabilidad            | RNF-07                 | El levantamiento: los empleados usarían computador y celular.                                                          |
| Rápido aun con mucho volumen: < 0,5 s en el 95% de las operaciones, 200 personas a la vez | Eficiencia de desempeño                  | RNF-04, RNF-05         | El levantamiento: "bastantes solicitudes, alto volumen". Se prueba con 5.000 empleados y 50.000 solicitudes simuladas. |
| Seguro y confidencial                                                                     | Seguridad                                | RNF-01, RNF-02, RNF-03 | La política de datos del cliente, basada en ISO; RN-13 (cada empresa solo ve lo suyo).                                 |
| Exacto con el dinero: al céntimo, nunca por encima de lo disponible                       | Adecuación funcional (exactitud)         | RNF-08                 | Es dinero de los trabajadores: un error de redondeo es inaceptable.                                                    |
| Trazable: registro que no se puede borrar                                                 | Seguridad (responsabilidad y no repudio) | RNF-09                 | El manejo de datos sensibles exige trazabilidad.                                                                       |
| Avisos confiables: 99% en menos de 5 minutos; reintentos                                  | Fiabilidad (tolerancia a fallas)         | RNF-10                 | Que un fallo del correo no detenga una aprobación ni un pago.                                                          |
| Fácil de mantener e instalar: un solo comando; 90% de pruebas en cálculos                 | Mantenibilidad / portabilidad            | RNF-11, RNF-12         | Reproducibilidad del entorno y confianza en los cálculos de montos.                                                    |

---

## 8. Sección 5 — Plan de trabajo de la primera iteración

### 8.1 Qué pide la plantilla

El plan de la primera iteración, **elaborado con una herramienta de planificación** (la guía
pide **Trello**) y compartido por un enlace que **no pida permisos de acceso**. La profesora
subraya que hay que precisar **cada tarea y cuándo** se realiza.

### 8.2 Fundamento

- **Iteración.** En Scrum (Schwaber y Sutherland, 2020) el trabajo se organiza en sprints de
  duración fija; al inicio de cada uno se planifica qué se entregará y cómo. Nuestra primera
  iteración es el **MVP**: el Sprint 1, del 23 de septiembre al 6 de octubre de 2026.
- **Tablero tipo kanban (Trello).** Hace visible el trabajo: cada tarjeta es una tarea con
  responsable y fecha, y las listas muestran en qué etapa está.
- **Etapas.** Se siguieron las cuatro del ejemplo de la profesora, que corresponden a los grupos
  de procesos de la gestión de proyectos: **Inicio, Planificación, Ejecución y Seguimiento y
  control**.

### 8.3 El plan de ALFA

![Tablero de la primera iteración](plan-primera-iteracion.png)

| Etapa                 | Qué incluye                                                                                                                  | Responsable               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Inicio (Sprint 0)     | Levantamiento con la empresa de validación, alcance (cuatro casos de uso y matriz de impacto), documentos del proyecto       | Todo el equipo            |
| Planificación         | Modelo de datos y contratos, repositorio e integración continua, replanificación del MVP a dos semanas, reparto de historias | Mario (PO)                |
| Ejecución (Sprint 1)  | Una tarjeta por épica (CU-01 a CU-04) con su responsable, más la integración y las pruebas de punta a punta                  | Cada responsable de épica |
| Seguimiento y control | Daily asíncrona, revisión cruzada de cada Pull Request, brief, demo del MVP, retrospectiva                                   | Todo el equipo            |

Las fechas de la etapa de ejecución son las reales del repositorio:

- CU-02 quedó en `develop` el 29/09 y CU-01 el 30/09.
- CU-03 y CU-04 subieron sus Pull Requests entre el 03/10 y el 05/10.

### 8.4 El tablero en Trello

**Tablero:** <https://trello.com/b/qwdA9Ihg/alfa-plan-de-trabajo-equipo-1> (público, creado
con el script del 5 de octubre de 2026). Su enlace va en la sección 5 del brief, donde estaba el
texto resaltado en amarillo. El tablero tiene seis listas: las cuatro etapas
de la primera iteración (las mismas de la Figura 2 y la Tabla 2) y los dos sprints de la
iteración 2, hasta la segunda entrega. Cada tarjeta tiene su responsable como etiqueta de color
(azul Mario, verde Marcel, morado Miguel, naranja José, negro todo el equipo) y su fecha. Las
tareas ya hechas aparecen como completadas.

**Opción A — con el script (2 minutos).**

1. Entrar a <https://trello.com/power-ups/admin>, crear un Power-Up cualquiera (por ejemplo
   "ALFA") en tu espacio de trabajo y copiar su **API key**.
2. En esa misma página, abrir el enlace **Token**, pulsar _Permitir_ y copiar el token.
3. Correr:
   ```bash
   export TRELLO_KEY=tu_api_key
   export TRELLO_TOKEN=tu_token
   python3 docs/brief-agil/crear-tablero-trello.py
   ```
   El script ([`crear-tablero-trello.py`](crear-tablero-trello.py)) crea el tablero
   **"ALFA — Plan de trabajo (Equipo 1)"**, lo deja **público** e imprime su enlace.
4. En Trello, agregar a los compañeros al tablero (_Compartir_) y asignar cada tarjeta a su
   responsable.

**Opción B — a mano.** Crear el tablero, ponerlo público (_Visibilidad → Pública_) y copiar las
listas y tarjetas que están en el script.

Al final, pegar el enlace en la sección 5 del brief, en lugar del texto resaltado, y quitar el
resaltado. Si se quiere, reemplazar la Figura 2 por una captura del tablero real, como hizo el
Equipo 11.

### 8.5 Cómo se entrega (instrucciones de la primera entrega)

Según _IS Instrucciones Primera Entrega SEP 26_:

- El brief se entrega **completo**, en **Google Docs**, en **modo edición** y con el
  **historial de versiones** visible.
- El enlace se envía al correo institucional de la profesora: **mperezpu@ucab.edu.ve**.
- El archivo se llama **`BRIEF EQUIPO XX X`**. El Equipo 11 lo nombró `Brief EQUIPO 11 1`; el
  nuestro sería `BRIEF EQUIPO 01 …` con el mismo patrón.

Pasos:

1. En Google Drive: _Nuevo → Subir archivo_ → `Brief ALFA - Equipo 1 v1.1.docx`.
2. Abrirlo con _Abrir con → Documentos de Google_ (crea una copia en formato Docs) y cambiarle
   el nombre a `BRIEF EQUIPO 01 …`.
3. Revisar que se vean bien la tabla de contenidos, las tablas y las dos figuras.
4. Pegar el enlace de Trello (8.4).
5. _Compartir_ → agregar a los cuatro integrantes como **editores** y a la profesora como
   **editora**, para que pueda ver el historial de versiones (_Archivo → Historial de versiones_).
6. Desde ahí, **cada cambio** queda en el historial con su autor. Por eso las correcciones se
   hacen en el mismo documento de Google, no en el Word, y se anota una fila en el histórico de
   revisiones (versión, fecha, descripción y autores).
7. Enviar el enlace desde el correo institucional.

---

## 9. Guía de estudio: lo que todos deben dominar

### 9.1 El proyecto en 30 segundos

> **ALFA** (Adelanto de Liquidez Fácil y Anticipado) es una plataforma web para que los
> trabajadores en Venezuela soliciten en línea los anticipos a los que ya tienen derecho por
> ley, empezando por el anticipo de hasta el **75% de la garantía de prestaciones sociales**
> (Art. 144 de la LOTTT). Valida la solicitud, ajusta el monto a lo disponible, la lleva a la
> aprobación de RRHH y avisa a cada área cuando le toca actuar. **ALFA no mueve dinero**: emite
> una instrucción de pago que la empresa ejecuta por su contabilidad o su fideicomiso. Hoy ese
> trámite se hace por correo y tarda más de dos semanas.

### 9.2 Cifras que hay que saber de memoria

| Dato                              | Valor                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tope del anticipo de prestaciones | **75%** de la garantía acumulada (Art. 144 LOTTT, RN-02)                                                                                                     |
| Garantía de prestaciones          | **15 días de salario por trimestre**, más días adicionales por cada año de servicio a partir del primero, acumulativos hasta 30 días (Art. 142 LOTTT, RN-01) |
| Monto disponible                  | **tope − pagado − comprometido** (RN-03)                                                                                                                     |
| Causales (Art. 144)               | Vivienda, liberación de hipoteca, educación y salud, del trabajador o de su familia (RN-06)                                                                  |
| Empresa de validación             | ~**50 empleados**, nómina en **WinLedger**                                                                                                                   |
| Tiempo actual del trámite         | **Más de dos semanas** (línea base para medir la mejora)                                                                                                     |
| Casos de uso iniciales / épicas   | **4**: CU-01 Solicitudes, CU-02 Empresas, CU-03 Empleados, CU-04 Notificaciones                                                                              |
| Entrega del MVP                   | **6 de octubre de 2026** (versión 1.0)                                                                                                                       |
| Segunda entrega                   | **Semana 8, 3 de noviembre de 2026** (versión 2.0, iteración 2)                                                                                              |
| Usabilidad                        | Solicitud en **< 5 minutos**, **SUS ≥ 68**                                                                                                                   |
| Desempeño                         | **< 0,5 s** en el 95% de las operaciones con **5.000** empleados y **50.000** solicitudes; **200** usuarios simultáneos                                      |
| Avisos                            | **99%** en menos de **5 minutos**, hasta **3** reintentos                                                                                                    |
| Sesión                            | Se cierra sola a los **60 minutos** o menos                                                                                                                  |
| Soportes                          | PDF, JPG o PNG de hasta **10 MB**; obligatorios: planilla (la genera ALFA) y presupuesto (RN-07)                                                             |

### 9.3 El recorrido de un anticipo (hay que poder contarlo sin leer)

1. **RRHH configura la empresa:** tipos de anticipo, usuarios y roles. En una pyme, Tesorería se
   llama Administración y Finanzas se llama Gerencia.
2. **RRHH registra a los empleados.** ALFA calcula su garantía y su saldo disponible.
3. **El empleado acepta la política de datos** y llena la planilla: tipo, causal y monto. Antes de
   enviar ve cuánto puede pedir. Si pide de más, **no se rechaza: se ajusta** al disponible (RN-04).
4. **Adjunta el presupuesto y envía.** ALFA genera la planilla y valida:
   - sin presupuesto, no se puede enviar;
   - sin saldo, no se puede enviar;
   - una causal fuera del Art. 144 se rechaza.

   Si todo está bien, la solicitud queda **En revisión** y RRHH recibe el aviso.

5. **RRHH aprueba o rechaza.** Un rechazo siempre lleva motivo. Al aprobar, ALFA emite la
   **instrucción de pago** y avisa a Tesorería, a Finanzas y al empleado.
6. **Tesorería paga fuera de ALFA** y registra la referencia. La solicitud queda **Pagada**, se
   actualiza el saldo y se avisa al empleado y a Finanzas.

Estados de la solicitud: Borrador → Enviada → En revisión → Aprobada → Pago instruido → Pagada,
más Rechazada y Cancelada.

### 9.4 Cómo se conectan las cinco secciones (la pregunta que más suma puntos)

La lógica del brief es una **cadena**, y conviene explicarla así:

```
Levantamiento ─▶ METAS ─▶ PERSONAS ─▶ IMPACTOS ─▶ ENTREGABLES      (1. Necesidad)
                                                       │
                                                       ▼
                                      HISTORIAS ordenadas por recorrido
                                      y cortadas en releases R1/R2/R3 (2. Backlog)
                                                       │
                          límites que no se negocian ──┤ (3. Restricciones)
                          qué tan bien debe funcionar ─┤ (4. Rangos de calidad)
                                                       ▼
                                      Tareas, responsables y fechas
                                      de la primera iteración (R1)     (5. Plan)
```

Cada entregable de la matriz aparece como historia en el mapa. Cada historia de R1 aparece en el
plan dentro de su épica. Las restricciones y los rangos de calidad aplican a todo.

## 10. Preguntas probables y cómo responderlas

### Sobre el brief en general

**¿Por qué el brief está en lenguaje de negocio y no técnico?**
Porque es el acuerdo con el cliente, y el cliente debe poder leerlo y aceptarlo. El detalle
técnico está en el Documento de Arquitectura y en la Especificación de Requisitos.

**¿Por qué versión 1.0, si sus documentos dicen 3.1?**
Porque el brief ágil es un artefacto nuevo y su primera versión es la 1.0, como indicó la
profesora. La versión 3.1 corresponde a los documentos del proyecto (Brief extendido,
Especificación y Arquitectura), que son otros artefactos.

**¿De dónde sacaron la necesidad?**
De un levantamiento de información con una empresa real de unos 50 empleados que hoy gestiona
los anticipos por correo. Las respuestas están en el Anexo A del documento del proyecto.

### Sobre la matriz de impacto

**¿Cuál es la diferencia entre impacto y entregable?**
El impacto es un **cambio de conducta** de una persona; el entregable es **lo que el software le
da** para lograrlo. Ejemplo: "RRHH recibe solicitudes completas y decide en días" (impacto) se
logra con "Validación automática y bandeja de revisión" (entregables).

**¿Por qué las metas no son funcionalidades?**
Porque en un mapa de impacto la meta es el **porqué** del negocio. Si la meta fuera "registrar
solicitudes", no sabríamos para qué sirve. "Que el empleado obtenga su anticipo sin papeles ni
correos" explica el valor y permite descartar lo que no aporta.

**¿Por qué no está el Administrador de la plataforma?**
Porque es un rol interno de ALFA (el equipo que da de alta a las empresas cliente), no una
persona de la empresa cuyo comportamiento queremos cambiar. Por eso tampoco está en el diagrama
de casos de uso inicial, según la observación de la profesora.

### Sobre el backlog

**¿Qué es un release y por qué hay tres?**
Un release es una entrega de valor al cliente. La profesora pidió el MVP en dos semanas (R1, 6 de
octubre). La segunda entrega del plan de evaluación es en la semana 8 (R2, 3 de noviembre). Lo que
no cabe ahí queda en R3, para las entregas siguientes, que todavía no tienen contenido asignado.

**¿Qué significan los colores del mapa?**
Quién realiza cada historia (leyenda al pie). Sirve para comprobar que cada persona de la matriz
de impacto tiene historias en el MVP: el empleado solicita, RRHH decide, Tesorería confirma el
pago y Finanzas consulta el dashboard.

**¿Por qué R1 incluye los avisos, si se podrían dejar para después?**
Porque una de las metas es que cada área actúe a tiempo. Sin avisos, Tesorería no sabría cuándo
pagar y el flujo no funcionaría de punta a punta. R1 tiene que ser un esqueleto que camina.

**¿Por qué la columna "Revisar, decidir y pagar" no tiene historias en R2?**
Porque ese flujo queda completo en el MVP. En la iteración 2 crece lo que lo rodea:
configuración por empresa, otro tipo de anticipo y reportes.

### Sobre restricciones y calidad

**¿Cuál es la diferencia entre una restricción y un rango de calidad?**

- La **restricción limita las opciones**: por ejemplo, "solo por navegador" o "no mueve dinero".
- El **rango de calidad dice qué tan bien** debe funcionar: por ejemplo, "responde en menos de
  medio segundo".

Los dos son no funcionales, pero la restricción se acepta como un hecho y el rango se mide.

**¿Por qué ALFA no mueve dinero?**
Para no ser una entidad financiera regulada ni custodiar fondos. La empresa ya paga por su
contabilidad o su fideicomiso; ALFA le entrega una instrucción validada y registra la
confirmación del pago.

**¿Cómo van a comprobar que es "rápido" o "fácil de usar"?**

- **Rapidez:** con pruebas de carga sobre 5.000 empleados y 50.000 solicitudes simuladas, y 200
  usuarios a la vez.
- **Facilidad de uso:** midiendo el tiempo de una solicitud (menos de 5 minutos) y aplicando el
  cuestionario SUS a usuarios de prueba (meta: 68 o más).

**¿Por qué SUS 68?**
Porque 68 es el promedio de referencia de la escala SUS: superarlo significa una usabilidad mejor
que la media de los sistemas evaluados.

### Sobre el plan

**¿Por qué Trello y por qué esas etapas?**
Porque la profesora lo pide como herramienta de planificación compartible. Las etapas siguen su
ejemplo: Inicio, Planificación, Ejecución y Seguimiento y control.

**¿Qué pasa si una épica se atrasa?**
CU-01 se desarrolló contra los "contratos" de los demás módulos, así que no tuvo que esperar a
nadie. Si una épica se atrasa, se prioriza con MoSCoW: lo _Could_ se descarta primero para
proteger el MVP.

## 11. Qué defiende cada integrante

Todos deben poder contar el proyecto completo (sección 9), pero cada uno profundiza en su épica.

### Mario Sánchez — Product Owner y CU-01 Solicitudes

- **Defiende:** la visión general, la cadena entre secciones (9.4), el plan de la primera
  iteración y CU-01.
- **Puntos clave:**
  - El monto se **ajusta** y no se rechaza (RN-04).
  - Sin presupuesto no se envía (RN-07), y la planilla la genera ALFA.
  - Solo RRHH decide, y un rechazo siempre lleva motivo (RN-08).
  - ALFA emite la instrucción de pago, pero no paga (RN-09).
  - La solicitud nunca queda en "Enviada": termina En revisión o Rechazada.
- **Pregunta difícil:** "¿Qué pasa si dos solicitudes del mismo empleado se envían a la vez?"
  Se procesan una detrás de la otra, así que nunca comprometen dos veces el mismo saldo.

### Marcel Garavito — CU-02 Empresas y seguridad

- **Defiende:** la meta "cada empresa con sus reglas y datos protegidos" y el rango "Seguro y
  confidencial".
- **Puntos clave:**
  - Perfil de empresa grande o pyme, y quién recibe cada aviso según el perfil (RN-10).
  - Usuarios y roles.
  - El consentimiento de datos antes de la primera solicitud.
  - La auditoría que no se puede borrar.
  - Cada empresa solo ve sus datos (RN-13).
  - Desactivar no borra el historial (RN-14).
- **Pregunta difícil:** "¿Cómo evitan que una empresa vea datos de otra?" Cada consulta se
  filtra por la empresa del usuario, y una prueba automática verifica que RRHH de la empresa A
  nunca obtiene datos de la empresa B.

### Miguel Goncalves — CU-03 Empleados

- **Defiende:** el entregable "Cálculo de la garantía y del saldo disponible" y el rango "Exacto
  con el dinero".
- **Puntos clave:**
  - La garantía son 15 días de salario por trimestre, más días adicionales por cada año de
    servicio a partir del primero (RN-01).
  - El tope es el 75% (RN-02), y el disponible es tope − pagado − comprometido (RN-03).
  - La carga por CSV llega en la iteración 2.
- **Ejemplo para la pizarra:** garantía 1.000,00 → tope 750,00. Si ya cobró 300,00 y pide
  600,00, el aprobable es 450,00. Si otra solicitud por 400,00 está en revisión y pide 400,00,
  el aprobable es 350,00.
- **Pregunta difícil:** "¿Por qué no se integran con WinLedger?" Porque está fuera del alcance
  académico. Se usa un archivo exportado de la nómina; la integración directa queda como visión
  futura.

### José Berroterán — CU-04 Notificaciones y reportes

- **Defiende:** la meta "cada área se entera a tiempo" y el rango "Avisos confiables".
- **Puntos clave:**
  - Quién recibe cada aviso: RRHH cuando llega una solicitud; Tesorería, Finanzas y el empleado
    cuando se aprueba; el empleado cuando se rechaza, con el motivo; el empleado y Finanzas
    cuando se paga.
  - Los avisos llegan por correo y en la aplicación.
  - El correo se envía aparte y se reintenta hasta 3 veces, así que su falla no detiene la
    aprobación.
  - El dashboard muestra las solicitudes por estado y por tipo.
- **Pregunta difícil:** "¿Qué pasa si el servidor de correo se cae?" El aviso queda en la
  bandeja de la aplicación, se reintenta tres veces y, si sigue fallando, se marca como fallido
  sin afectar la operación que lo originó.

## 12. Glosario

| Término                      | Definición                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Artefacto**                | Toda pieza de información generada en el desarrollo (brief, diseño, código).                                                 |
| **Mapa de impacto**          | Técnica que relaciona metas de negocio con personas, cambios de conducta y entregables (Adzic, 2012).                        |
| **User Story Map**           | Backlog en dos dimensiones: actividades del usuario (horizontal) e historias (vertical), cortado en releases (Patton, 2014). |
| **Historia de usuario**      | Necesidad expresada desde el usuario: "Como _rol_, quiero _acción_, para _beneficio_".                                       |
| **Épica**                    | Historia grande que agrupa varias; en ALFA, cada caso de uso inicial (CU-01 a CU-04).                                        |
| **Release**                  | Entrega de valor al cliente (R1 = MVP, R2 = iteración 2 en la semana 8, R3 = entregas siguientes).                           |
| **MVP**                      | Producto mínimo viable: lo mínimo que aporta valor y permite validar con el cliente.                                         |
| **Esqueleto que camina**     | Primer release que recorre todo el flujo de punta a punta, aunque sea de forma sencilla.                                     |
| **Restricción**              | Condición impuesta que limita las opciones de solución.                                                                      |
| **Rango de calidad**         | Requisito no funcional verificable: qué tan bien funciona el sistema.                                                        |
| **MoSCoW**                   | Priorización en _Must_ (imprescindible), _Should_ (importante), _Could_ (si hay tiempo) y _Won't_ (no ahora).                |
| **SUS**                      | _System Usability Scale_: cuestionario estándar de 10 ítems que da un puntaje de 0 a 100.                                    |
| **Garantía de prestaciones** | Monto que el empleador deposita trimestralmente a favor del trabajador (Art. 142 LOTTT).                                     |
| **Monto disponible**         | Tope menos lo pagado y lo comprometido en solicitudes abiertas.                                                              |
| **Monto aprobable**          | El solicitado, o el disponible si el solicitado lo supera.                                                                   |
| **Instrucción de pago**      | Documento que ALFA emite al aprobar para que la empresa pague por su canal.                                                  |

## 13. Lista de verificación antes de presentar

- [x] Crear el tablero público de Trello (ver 8.4).
- [ ] Pegar su enlace en la sección 5 del brief de Google Docs, quitando el resaltado amarillo.
- [ ] Subir el brief a Google Docs con el nombre `BRIEF EQUIPO 01 …`, compartirlo en modo edición
      y enviar el enlace a mperezpu@ucab.edu.ve desde el correo institucional (ver 8.5).
- [ ] Abrir el brief en Word y actualizar campos (clic derecho en la tabla de contenidos →
      _Actualizar campos_) si se cambió algo.
- [ ] Si hay correcciones de la profesora, agregar una fila en el histórico (versión 1.1, fecha,
      descripción precisa y autores) y actualizar la versión y la fecha del encabezado.
- [ ] Cada integrante puede contar el proyecto en 30 segundos (9.1) y el recorrido de un
      anticipo sin leer (9.3).
- [ ] Cada integrante domina su parte de la sección 11 y la pregunta difícil de su épica.
- [ ] Todos saben explicar la cadena entre las cinco secciones (9.4).

## 14. Referencias

- Adzic, G. (2012). _Impact Mapping: Making a big impact with software products and projects_.
  Provoking Thoughts.
- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. En P. W. Jordan et al. (Eds.),
  _Usability Evaluation in Industry_ (pp. 189–194). Taylor & Francis.
- Cohn, M. (2004). _User Stories Applied: For Agile Software Development_. Addison-Wesley.
- ISO/IEC 25010:2011. _Systems and software engineering — Systems and software Quality
  Requirements and Evaluation (SQuaRE) — System and software quality models_.
- Patton, J. (2014). _User Story Mapping: Discover the Whole Story, Build the Right Product_.
  O'Reilly Media.
- Pérez de Ovalles, M. A. (2026). _Cómo se elabora el Brief_ (v10) y plantilla _Brief Ágil
  v2.0_. Universidad Católica Andrés Bello.
- República Bolivariana de Venezuela (2012). _Ley Orgánica del Trabajo, los Trabajadores y las
  Trabajadoras_ (LOTTT), artículos 142 y 144.
- Sauro, J. (2011). _A Practical Guide to the System Usability Scale: Background, Benchmarks &
  Best Practices_. Measuring Usability LLC.
- Schwaber, K. y Sutherland, J. (2020). _La Guía de Scrum_.
- Documentos del proyecto ALFA, versión 3.1: [`docs/proyecto-alfa.md`](../proyecto-alfa.md).
