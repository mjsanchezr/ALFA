# Guía del proyecto ALFA

**ALFA — Adelanto de Liquidez Fácil y Anticipado**
Plataforma de gestión de anticipos laborales para Venezuela.
Ingeniería de Software — Universidad Católica Andrés Bello (UCAB) · Versión 3.2 — Octubre 2026

Esta guía reúne en un solo lugar lo que dicen los tres documentos del curso (**Brief**,
**Especificación de Requisitos** y **Documento de Arquitectura**, más la versión consolidada),
para que todo el equipo trabaje con la misma referencia sin abrir los Word. Si hay una
diferencia entre esta guía y los documentos entregados, mandan los documentos: avisa al
Product Owner para corregir aquí.

**Cómo leerla:** las secciones 1 a 4 explican el _qué_ y el _porqué_; la 5 y la 6 son las
reglas y requisitos que hay que cumplir al programar; la 7 y la 8 explican el _cómo_ y la
organización. Al final de cada parte hay un recuadro **En el repo** con dónde vive eso en el
código.

## Contenido

1. [Resumen](#1-resumen)
2. [El problema y el levantamiento de información](#2-el-problema-y-el-levantamiento-de-información)
3. [Objetivo, propuesta de valor y modelo de negocio](#3-objetivo-propuesta-de-valor-y-modelo-de-negocio)
4. [Actores y alcance](#4-actores-y-alcance)
5. [Reglas de negocio y términos clave](#5-reglas-de-negocio-y-términos-clave)
6. [Casos de uso y requerimientos](#6-casos-de-uso-y-requerimientos)
7. [Arquitectura](#7-arquitectura)
8. [Organización del desarrollo](#8-organización-del-desarrollo)
9. [Validación y criterios de éxito](#9-validación-y-criterios-de-éxito)
10. [Supuestos, restricciones y riesgos](#10-supuestos-restricciones-y-riesgos)
11. [Anexo A — Respuestas del levantamiento](#anexo-a--respuestas-del-levantamiento)
12. [Anexo B — Visión a futuro: ALFA Autogestión](#anexo-b--visión-a-futuro-alfa-autogestión)

---

## 1. Resumen

ALFA es una plataforma web que digitaliza la gestión de los anticipos laborales a los que un
trabajador en Venezuela **ya tiene derecho**, empezando por el anticipo de hasta el **75% de
la garantía de prestaciones sociales (Art. 144 LOTTT)**. Hoy estos trámites se hacen por
correo, con planillas en físico y presupuestos que se pierden; tardan más de dos semanas y se
rechazan con frecuencia por requisitos incompletos.

Con ALFA, el empleado solicita su anticipo con una **planilla digital**; el sistema **valida
automáticamente** la causal, los soportes y el monto disponible; la solicitud pasa por la
**aprobación de RRHH**, y cada área (Tesorería, Finanzas o, en pymes, Administración y
Gerencia) recibe un **aviso** cuando le toca actuar.

> **ALFA no mueve dinero.** Emite una _instrucción de pago_ que la empresa ejecuta por su
> contabilidad o su fideicomiso, y registra la confirmación.

| Campo                 | Detalle                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tipo de sistema       | Plataforma web responsive (computador y celular)                                                                                                                                     |
| Clientes              | Pequeñas, medianas y grandes empresas venezolanas con nómina formal: sus áreas de RRHH, Finanzas y Tesorería, y sus empleados                                                        |
| Empresa de validación | Empresa real de ~50 empleados que usa **WinLedger** como nómina; revisa el producto al cierre de cada fase                                                                           |
| Equipo                | Mario Sánchez, Miguel Goncalves, José Berroterán y Marcel Garavito                                                                                                                   |
| Duración              | Sprint 0 (semanas 1–2), **MVP en 2 semanas** (entrega el 6 de octubre de 2026), **iteración 2** en 2 sprints (entrega el 3 de noviembre, semana 8) y entregas siguientes por definir |

---

## 2. El problema y el levantamiento de información

Un trabajador puede pedir un anticipo de hasta el 75% de su garantía de prestaciones para
**vivienda, liberación de hipoteca, educación o salud** (Art. 144 LOTTT). Las empresas también
reembolsan gastos como la comida por jornada extendida. Hoy todo es manual. El levantamiento
con la empresa de validación mostró que:

- Las solicitudes llegan **por correo**, con una planilla en físico y un presupuesto como soporte.
- El proceso completo, de la solicitud al pago, tarda **más de dos semanas**.
- El rechazo más común es por **requisitos incompletos**, sobre todo el presupuesto.
- Participan varias áreas (RRHH, Finanzas y Tesorería en empresas grandes; RRHH, Administración
  y Gerencia en pequeñas) y **cada una se entera del avance por su cuenta**.
- El **volumen de solicitudes es alto** y los reportes se arman a partir de la nómina.

### Hallazgos y decisiones que produjeron

| Hallazgo del levantamiento                                                                               | Decisión en la versión 3                                                                            |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Solicitudes por correo, planilla física y presupuesto; más de dos semanas                                | Planilla digital en ALFA. Las dos semanas son la **línea base** para medir la mejora                |
| El rechazo más común es por requisitos incompletos (presupuesto)                                         | No se puede enviar una solicitud sin los soportes de su causal (**RN-07**)                          |
| Se descuentan los anticipos previos                                                                      | Regla del monto disponible (**RN-03**)                                                              |
| Si se excede el tope, no se rechaza: se paga lo disponible                                               | El monto se **ajusta al disponible** en lugar de rechazar (**RN-04**)                               |
| Las causales aceptadas son las del Art. 144                                                              | Catálogo de causales fijo (**RN-06**)                                                               |
| Aprobación: RRHH, Finanzas y Tesorería (grande) o RRHH, Administración y Gerencia (pyme)                 | Perfil de empresa y reglas configurables de aprobadores y avisos (**RN-10**)                        |
| El pago lo hace la contabilidad o el fideicomiso, con plazos bancarios                                   | La instrucción de pago indica el canal; Tesorería/Administración confirma (**RN-09**)               |
| Existe reembolso de comida por jornada extendida, con factura, recibo o presupuesto                      | Segundo tipo de anticipo, en la **iteración 2** (**RN-11**)                                         |
| La alimentación se entrega con tarjetas (Tebca, Todoticket, Omega); no existe "anticipo de alimentación" | **Se elimina del alcance** (**RN-12**)                                                              |
| Prioridad del cliente: prestaciones; luego viáticos o jornada extendida                                  | MVP con prestaciones; jornada extendida en la iteración 2 y viáticos en una entrega posterior       |
| El volumen de solicitudes es alto                                                                        | Requisitos de rendimiento y concurrencia exigentes y avisos asíncronos (**RNF-04, RNF-05, RNF-10**) |
| Nómina en WinLedger y también en hojas de cálculo                                                        | Carga de empleados por **CSV** exportado de la nómina (**RF-EML-05**)                               |
| Los reportes deben permitir todos los cortes                                                             | Área en el empleado; reportes por total, tipo, empleado y área (**RF-REP-02**)                      |
| Política de protección de datos basada en estándares ISO                                                 | Controles de privacidad alineados con la política del cliente (**RNF-03**)                          |
| Los empleados usarían computador y celular                                                               | Interfaz web **responsive** (**RNF-07**)                                                            |

---

## 3. Objetivo, propuesta de valor y modelo de negocio

**Objetivo:** construir una plataforma que permita al empleado solicitar sus anticipos de ley
en línea, y que valide automáticamente los requisitos y el monto disponible, lleve la solicitud
por la aprobación de RRHH y avise a cada área en el momento en que le toca actuar.

**Propuesta de valor:** _"Tus anticipos de ley, sin correos, sin papeles perdidos y sin esperar semanas."_

**Modelo de negocio:** suscripción **B2B** pagada por la empresa (por empleado activo o tarifa
plana). Para el empleado es gratis.

| Modelo                                    | Estado       | Por qué                                                                       |
| ----------------------------------------- | ------------ | ----------------------------------------------------------------------------- |
| Suscripción B2B pagada por la empresa     | **Adoptado** | El segmento con más potencial son las pymes que hoy gestionan esto por correo |
| Comisión por anticipo cobrada al empleado | Descartado   | Cobrar por ejercer un derecho legal podría verse como una carga indebida      |
| Pago exprés cobrado al empleado           | Descartado   | ALFA no ejecuta pagos                                                         |

---

## 4. Actores y alcance

### Actores

| Actor                          | Rol en el sistema                                                                                                     | Rol en el código   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Empleado                       | Registra solicitudes, adjunta soportes y consulta su estatus                                                          | `EMPLEADO`         |
| Administrador de RRHH          | Revisa y aprueba o rechaza; gestiona empleados y la configuración de su empresa                                       | `ADMIN_RRHH`       |
| Tesorería / Administración     | Recibe la aprobación, ejecuta el pago **fuera de ALFA** y registra la confirmación. En pymes lo cumple Administración | `TESORERIA`        |
| Finanzas / Gerencia            | Se informa de aprobaciones y pagos, y consulta reportes. En pymes lo cumple Gerencia                                  | `FINANZAS`         |
| Administrador de la plataforma | Registra y mantiene las empresas cliente de ALFA                                                                      | `ADMIN_PLATAFORMA` |

> **Sobre el administrador de la plataforma:** es un rol **interno de ALFA** (el equipo que
> da de alta a las empresas cliente), no un actor de la empresa que usa el sistema. Por eso
> no aparece en el diagrama de casos de uso inicial (observación de la profesora). Sigue
> existiendo en el sistema como rol técnico para registrar empresas (UC-02.1).

### Los cuatro casos de uso iniciales (= las cuatro épicas)

![Diagrama de casos de uso inicial de ALFA](diagramas/casos-de-uso-inicial.png)

_Figura 1. Diagrama de casos de uso inicial (v3.1)._

| Caso de uso                                  | Qué cubre                                                                                                                                                                                                                                               | Responsable      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| **CU-01 Gestión de solicitudes de anticipo** | El empleado llena la planilla digital, adjunta soportes y consulta el estatus. El sistema verifica causal y soportes y ajusta el monto a lo disponible. RRHH aprueba o rechaza. Tesorería confirma el pago. Incluye historial y reportes de solicitudes | Mario Sánchez    |
| **CU-02 Gestión de empresas**                | Registro, modificación, desactivación y consulta de empresas cliente. Cada empresa configura tipos de anticipo, quién aprueba, quién paga y a quién se avisa, según su tamaño. Incluye usuarios, roles, autenticación, consentimiento y auditoría       | Marcel Garavito  |
| **CU-03 Gestión de empleados**               | Ingreso, modificación, desactivación y consulta de empleados, uno a uno o por CSV de la nómina. Cálculo de la garantía y del saldo disponible a partir del salario y la antigüedad                                                                      | Miguel Goncalves |
| **CU-04 Gestión de notificaciones**          | Avisos a cada actor cuando le toca actuar o debe estar informado, por correo y dentro de la aplicación. Incluye dashboard y reportes                                                                                                                    | José Berroterán  |

### Matriz de impacto (qué puede hacer cada actor)

| Actor                          | CU-01 Solicitudes                                     | CU-02 Empresas                                                       | CU-03 Empleados                                 | CU-04 Notificaciones                          |
| ------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------- |
| Empleado                       | Registra, adjunta soportes, consulta estatus, cancela | —                                                                    | Consulta sus datos y saldo                      | Se informa del estado de sus solicitudes      |
| Administrador de RRHH          | Revisa soportes, aprueba o rechaza, consulta reportes | Configura tipos, aprobadores, destinatarios y usuarios de su empresa | Registra, modifica, elimina, consulta e importa | Se informa de solicitudes nuevas y pendientes |
| Tesorería / Administración     | Consulta aprobadas, registra confirmación de pago     | —                                                                    | —                                               | Se informa de aprobaciones para pagar         |
| Finanzas / Gerencia            | Consulta solicitudes y reportes                       | —                                                                    | —                                               | Se informa de aprobaciones y pagos            |
| Administrador de la plataforma | —                                                     | Registra, modifica, elimina y consulta empresas                      | —                                               | —                                             |
| Sistema (automático)           | Valida causal y soportes, ajusta el monto             | —                                                                    | Calcula garantía y saldo                        | Emite los avisos de cada evento               |

### Fuera del alcance

- Ejecutar pagos o integrarse con bancos y fiduciarias.
- Integración automática con la nómina (se usa carga por **CSV**).
- Verificación automática de documentos con OCR o inteligencia artificial.
- Aplicación móvil nativa.
- Trámites distintos de los anticipos (vacaciones, préstamos): son visión futura ([Anexo B](#anexo-b--visión-a-futuro-alfa-autogestión)).

> **En el repo:** los roles están en `shared/src/dominio.ts` (`ROLES`, `ETIQUETA_ROL`); la matriz
> de impacto está aplicada con `requerirRol(...)` en `backend/src/modules/*/rutas/`.

---

## 5. Reglas de negocio y términos clave

| ID        | Regla                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **RN-01** | La garantía de prestaciones equivale a **15 días de salario por trimestre**, más días adicionales por cada año de servicio a partir del primero, acumulativos hasta 30 días (Art. 142 LOTTT) |
| **RN-02** | El tope del anticipo de prestaciones es el **75% de la garantía acumulada** (Art. 144 LOTTT)                                                                                                 |
| **RN-03** | **Monto disponible = tope − anticipos pagados − montos comprometidos** en solicitudes "En Revisión", "Aprobada" o "Pago Instruido"                                                           |
| **RN-04** | Si el monto solicitado supera el disponible, **no se rechaza**: el monto aprobable se ajusta al disponible y el empleado lo ve antes de enviar                                               |
| **RN-05** | Si el monto disponible es cero, la solicitud **no puede enviarse**                                                                                                                           |
| **RN-06** | Causales de prestaciones: vivienda (construcción, adquisición, mejora o reparación), liberación de hipoteca, educación, y atención médica y hospitalaria, del trabajador o su familia        |
| **RN-07** | Soportes obligatorios del anticipo de prestaciones: la **planilla de solicitud** (generada por ALFA) y un **presupuesto** que respalde la causal. Sin ellos no se puede enviar               |
| **RN-08** | **Solo el Administrador de RRHH** aprueba o rechaza; todo rechazo requiere un **motivo**                                                                                                     |
| **RN-09** | ALFA no ejecuta pagos. La instrucción de pago indica el canal (contabilidad o fideicomiso) y Tesorería o Administración registra la confirmación                                             |
| **RN-10** | Destinatarios de avisos por defecto: empresas grandes → RRHH, Finanzas y Tesorería; pymes → RRHH, Administración y Gerencia. Cada empresa puede modificarlos                                 |
| **RN-11** | El reembolso por jornada extendida sigue la política de la empresa, con tope configurable y factura o recibo como soporte                                                                    |
| **RN-12** | El beneficio de alimentación no admite anticipo y queda fuera del sistema                                                                                                                    |
| **RN-13** | Un usuario **solo accede a los datos de su propia empresa**                                                                                                                                  |
| **RN-14** | Eliminar una empresa o un empleado es una **desactivación**: su historial y su auditoría se conservan                                                                                        |

> **Nota legal:** RN-01, RN-02 y RN-06 se verificaron contra el texto oficial de la LOTTT el
> 17/10/2026 ([verificación](verificacion-lottt.md), issue #7): RN-02 y RN-06 coinciden; RN-01 coincide
> en su lectura literal y tiene dos puntos por confirmar con la empresa de validación. No sustituyen
> una opinión legal formal.

### Ejemplo de RN-02 a RN-04

Garantía acumulada 1.000,00 → tope 750,00. Ya se pagaron 300,00 y no hay solicitudes abiertas
→ disponible 450,00. El empleado pide 600,00 → **monto aprobable 450,00** (se ajusta, no se rechaza).

### Términos clave

| Término                  | Definición                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Garantía de prestaciones | Monto que el empleador deposita trimestralmente a favor del trabajador (Art. 142 LOTTT)                                           |
| Anticipo de prestaciones | Adelanto de hasta el 75% de la garantía para las causales del Art. 144 LOTTT                                                      |
| Causal                   | Motivo legal o de política que justifica el anticipo (ej. vivienda, salud)                                                        |
| Soporte                  | Documento que respalda la causal: planilla, presupuesto, factura o recibo                                                         |
| Monto disponible         | Tope del anticipo menos lo ya pagado y lo comprometido en solicitudes abiertas                                                    |
| Monto aprobable          | El solicitado, o el disponible si el solicitado lo excede                                                                         |
| Instrucción de pago      | Documento que ALFA genera al aprobar, para que la empresa pague por su canal                                                      |
| Perfil de empresa        | Grande o pyme; determina por defecto qué áreas aprueban, pagan y se informan. En el levantamiento, "grande" es más de 30 personas |

> **En el repo:** las constantes (causales, soportes, perfiles) están en `shared/src/dominio.ts`;
> RN-04, RN-08, RN-13 y RN-14 también están garantizadas por la base de datos
> ([modelo-de-datos.md](modelo-de-datos.md#reglas-que-garantiza-la-propia-base-de-datos)).

---

## 6. Casos de uso y requerimientos

Los estados que se mencionan son los de la [máquina de estados](modelo-de-datos.md#máquina-de-estados-de-la-solicitud).

### 6.1 CU-01 Gestión de solicitudes de anticipo

**UC-01.1 Registrar solicitud** — _Empleado_

- **Precondiciones:** autenticado, consentimiento aceptado y saldo disponible mayor que cero.
- **Flujo:** (1) elige el tipo de anticipo y ve su saldo; (2) completa la planilla: causal y monto;
  (3) adjunta el presupuesto y los demás soportes; (4) envía → "Enviada" y se procesa (UC-01.2).
- **Alternos:** 2a) el monto supera el disponible → se muestra el aprobable ajustado (RN-04);
  3a) falta un soporte → no se permite enviar y se indica cuál; 4a) cancela el borrador → "Cancelada".

**UC-01.2 Procesar solicitud** — _Sistema_

- **Flujo:** (1) obtiene el saldo (CU-03); (2) verifica causal y soportes; (3) fija el monto
  aprobable (RN-04); (4) pasa a "En Revisión" y dispara el aviso a RRHH (CU-04).
- **Alterno:** causal inválida o saldo cero → "Rechazada" con motivo y aviso al empleado.
- **Postcondición:** la solicitud **nunca queda en "Enviada"**.

**UC-01.3 Aprobar o rechazar** — _Administrador de RRHH_

- **Flujo:** abre la solicitud desde su bandeja, revisa planilla y presupuesto, aprueba →
  "Aprobada"; el sistema emite la instrucción de pago → "Pago Instruido" y avisa a Tesorería,
  Finanzas y empleado.
- **Alterno:** soportes insuficientes → rechaza con motivo obligatorio → "Rechazada" y aviso al empleado.
- **Postcondición:** decisión registrada en la auditoría con usuario, fecha y motivo.

**UC-01.4 Registrar confirmación de pago** — _Tesorería / Administración_

- **Flujo:** consulta las solicitudes con pago instruido; tras pagar por contabilidad o
  fideicomiso, registra referencia y fecha → "Pagada"; se actualiza el saldo y se avisa al
  empleado y a Finanzas.
- **Alterno:** el pago no pudo ejecutarse → se registra la incidencia y sigue en "Pago Instruido".

### 6.2 CU-02 Gestión de empresas

**UC-02.1 Registrar, modificar, eliminar y consultar empresa** — _Administrador de la plataforma_

- Registra nombre, RIF y perfil (grande o pyme). El sistema crea la configuración por defecto
  (tipo "prestaciones sociales" y destinatarios según el perfil) y el primer Administrador de RRHH.
  Eliminar = desactivar (RN-14). **RIF duplicado → se rechaza.**

**UC-02.2 Configurar aprobadores y destinatarios** — _Administrador de RRHH_

- Asigna qué rol recibe cada evento (nueva solicitud, aprobación, rechazo, pago) y por qué canal.
  **Un evento no puede quedar sin destinatario.** Los cambios quedan auditados.

### 6.3 CU-03 Gestión de empleados

**UC-03.1 Registrar, modificar, eliminar y consultar empleado** — _Administrador de RRHH_

- Registra cédula, nombre, área, cargo, salario integral y fecha de ingreso; el sistema calcula
  garantía y saldo (UC-03.3); opcionalmente crea su usuario. **Cédula duplicada en la empresa →
  se rechaza.** Eliminar = desactivar sin borrar el historial.

**UC-03.2 Importar empleados por CSV** — _Administrador de RRHH_

- Carga un CSV de la nómina; el sistema valida fila por fila y muestra una vista previa con
  filas válidas y errores; al confirmar, registra las válidas. Si todas tienen errores, no se
  importa nada y se descarga el reporte de errores.

**UC-03.3 Calcular garantía y saldo disponible** — _Sistema_

- Calcula la garantía (RN-01), el tope (RN-02) y descuenta lo pagado y lo comprometido (RN-03).
  Guarda el saldo con la fecha de cálculo.
- **Se dispara** al registrar o modificar al empleado, al cierre de cada trimestre y en cada
  cambio de estado de una solicitud.

### 6.4 CU-04 Gestión de notificaciones

**UC-04.1 Emitir notificación por evento** — _Sistema_

- Ocurre un evento → se determinan los destinatarios con las reglas de la empresa → se crea el
  aviso en la bandeja de cada uno → se **encola** el correo y un proceso aparte lo envía.
- Si falla el correo: **hasta 3 reintentos**; luego queda como fallido y sigue visible en la app.
- **El envío nunca retrasa la operación que lo originó.**

| Evento                        | Empresa grande      | Pyme                     | Empleado       |
| ----------------------------- | ------------------- | ------------------------ | -------------- |
| Solicitud lista para revisión | RRHH                | RRHH                     | —              |
| Solicitud aprobada            | Tesorería, Finanzas | Administración, Gerencia | Sí             |
| Solicitud rechazada           | —                   | —                        | Sí, con motivo |
| Pago confirmado               | Finanzas            | Gerencia                 | Sí             |

### 6.5 Requerimientos funcionales

Prioridad MoSCoW: **Must** (imprescindible en su entrega), **Should** (importante), **Could** (si
hay tiempo). La columna **Entrega** indica si el requerimiento va en el **MVP** (v1.0, 6 de
octubre), en la **iteración 2** (v2.0, 3 de noviembre, semana 8) o en una entrega **posterior**
(tercera a quinta entrega del curso, contenido por definir).

**CU-01 Solicitudes**

| ID        | Requerimiento                                                                        | Entrega     | Prioridad |
| --------- | ------------------------------------------------------------------------------------ | ----------- | --------- |
| RF-SOL-01 | Registrar una solicitud con planilla digital (tipo, causal, monto)                   | MVP         | Must      |
| RF-SOL-02 | Mostrar el saldo disponible y el monto aprobable ajustado antes de enviar            | MVP         | Must      |
| RF-SOL-03 | Adjuntar soportes (PDF, JPG o PNG, máx. 10 MB) y exigir los requeridos por la causal | MVP         | Must      |
| RF-SOL-04 | Procesar automáticamente: causal, soportes y monto aprobable                         | MVP         | Must      |
| RF-SOL-05 | Transiciones de estado, incluida la cancelación por el empleado                      | MVP         | Must      |
| RF-SOL-06 | Bandeja de RRHH para aprobar o rechazar, con motivo obligatorio al rechazar          | MVP         | Must      |
| RF-SOL-07 | Emitir la instrucción de pago con el canal (contabilidad o fideicomiso)              | MVP         | Must      |
| RF-SOL-08 | Registrar la confirmación del pago por Tesorería o Administración                    | MVP         | Must      |
| RF-SOL-09 | Consultar estatus e historial de las solicitudes propias                             | MVP         | Must      |
| RF-SOL-10 | Reembolsos por jornada extendida con factura o recibo                                | Iteración 2 | Should    |
| RF-SOL-11 | Anticipos de viáticos con presupuesto                                                | Posterior   | Could     |
| RF-REP-01 | Dashboard de solicitudes por estado y tipo                                           | MVP         | Must      |
| RF-REP-02 | Reportes por total, tipo, empleado, área y periodo, exportables a PDF y Excel        | Iteración 2 | Should    |

**CU-02 Empresas**

| ID        | Requerimiento                                                          | Entrega     | Prioridad |
| --------- | ---------------------------------------------------------------------- | ----------- | --------- |
| RF-EMR-01 | Registrar, modificar, desactivar y consultar empresas                  | MVP         | Must      |
| RF-EMR-02 | Configurar tipos de anticipo; "prestaciones sociales" viene precargado | MVP         | Must      |
| RF-EMR-03 | Gestionar usuarios y roles de la empresa                               | MVP         | Must      |
| RF-EMR-04 | Autenticación con correo y contraseña, y recuperación de contraseña    | MVP         | Must      |
| RF-EMR-05 | Registrar el consentimiento de datos antes de la primera solicitud     | MVP         | Must      |
| RF-EMR-06 | Registrar de forma inmutable los eventos sensibles en la auditoría     | MVP         | Must      |
| RF-EMR-07 | Configurar perfil de empresa, aprobadores y destinatarios de avisos    | Iteración 2 | Should    |
| RF-EMR-08 | Consultar la auditoría con filtros                                     | Iteración 2 | Should    |
| RF-EMR-09 | Autenticación de dos factores opcional                                 | Posterior   | Could     |

**CU-03 Empleados**

| ID        | Requerimiento                                                                   | Entrega     | Prioridad |
| --------- | ------------------------------------------------------------------------------- | ----------- | --------- |
| RF-EML-01 | Registrar, modificar, desactivar y consultar empleados, incluida su área        | MVP         | Must      |
| RF-EML-02 | Calcular la garantía de prestaciones (RN-01)                                    | MVP         | Must      |
| RF-EML-03 | Calcular el saldo disponible (RN-02 y RN-03)                                    | MVP         | Must      |
| RF-EML-04 | Permitir al empleado consultar sus datos y su saldo                             | MVP         | Must      |
| RF-EML-05 | Importar empleados desde un CSV de la nómina, con errores por fila              | Iteración 2 | Should    |
| RF-EML-06 | Recalcular saldos al cambiar salario o antigüedad y al cierre de cada trimestre | Iteración 2 | Should    |

**CU-04 Notificaciones**

| ID        | Requerimiento                                                                          | Entrega     | Prioridad |
| --------- | -------------------------------------------------------------------------------------- | ----------- | --------- |
| RF-NOT-01 | Avisar a RRHH cuando una solicitud queda lista para revisión                           | MVP         | Must      |
| RF-NOT-02 | Avisar la aprobación a Tesorería, a Finanzas y al empleado                             | MVP         | Must      |
| RF-NOT-03 | Avisar el rechazo al empleado, con el motivo                                           | MVP         | Must      |
| RF-NOT-04 | Avisar el pago confirmado al empleado y a Finanzas                                     | MVP         | Must      |
| RF-NOT-05 | Bandeja de notificaciones en la app, con leídas y no leídas                            | MVP         | Must      |
| RF-NOT-06 | Envío de correos asíncrono con hasta 3 reintentos                                      | MVP         | Must      |
| RF-NOT-07 | Aplicar las reglas de destinatarios configuradas por cada empresa                      | Iteración 2 | Should    |
| RF-NOT-08 | Recordar a los aprobadores las solicitudes pendientes por más de un plazo configurable | Posterior   | Could     |

### 6.6 Requerimientos no funcionales

| ID     | Categoría               | Requerimiento y cómo se verifica                                                                                           |
| ------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| RNF-01 | Seguridad               | Contraseñas con hash (bcrypt o argon2); JWT que expira en **60 minutos o menos**; todo por HTTPS                           |
| RNF-02 | Aislamiento             | Una prueba automatizada verifica que un usuario de la empresa A **nunca** obtiene datos de la B                            |
| RNF-03 | Privacidad              | Soportes **cifrados en reposo**, accesibles solo por su dueño y por RRHH de su empresa                                     |
| RNF-04 | Rendimiento             | El 95% de las respuestas en **menos de 500 ms** con 5.000 empleados y 50.000 solicitudes; **todos los listados paginados** |
| RNF-05 | Concurrencia            | Prueba de carga con **200 usuarios simultáneos** sin errores                                                               |
| RNF-06 | Usabilidad              | Una solicitud con soportes se completa en **menos de 5 minutos**; SUS de 68 o más                                          |
| RNF-07 | Compatibilidad          | Dos últimas versiones de Chrome, Edge, Firefox y Safari, desde **360 px** de ancho                                         |
| RNF-08 | Exactitud               | Cálculos **exactos al céntimo**; ninguna solicitud se aprueba por encima de su monto aprobable                             |
| RNF-09 | Auditabilidad           | El 100% de los eventos sensibles queda registrado; la aplicación **no puede modificar ni borrar** la auditoría             |
| RNF-10 | Confiabilidad de avisos | El 99% de los avisos llega en menos de 5 minutos; un fallo de correo no afecta la operación                                |
| RNF-11 | Mantenibilidad          | Cobertura de pruebas de **90% en cálculo y validaciones**, 60% en el resto                                                 |
| RNF-12 | Portabilidad            | Todo el entorno se levanta con Docker Compose con **un solo comando**                                                      |
| RNF-13 | Localización            | Interfaz en español; montos con dos decimales y moneda configurable por empresa                                            |

> **En el repo:** RNF-01, RNF-02 y RNF-04 (paginación) ya tienen base en
> `backend/src/shared/`; RNF-05 en `tests/carga/api.js`; RNF-11 en la configuración de cobertura
> de Jest y Vitest; RNF-12 en `docker-compose.yml`.

---

## 7. Arquitectura

### 7.1 Decisiones de arquitectura

| Decisión                                                                | Motivo                                                                                  | Alternativa descartada                    |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| ALFA no ejecuta pagos: emite instrucciones y registra confirmaciones    | Evita regulación financiera y riesgo de custodia                                        | Pasarela de pago integrada                |
| **Monolito modular**: un backend con un módulo por épica                | Un equipo de 4 despliega y prueba una sola aplicación, con límites claros entre módulos | Microservicios: demasiada infraestructura |
| Notificaciones **asíncronas** con una cola de trabajos                  | Con alto volumen, el correo no debe bloquear ni hacer fallar la aprobación              | Enviar el correo en la misma petición     |
| Cola sobre PostgreSQL (**pg-boss**)                                     | Sin un servicio adicional que operar                                                    | Redis con BullMQ, si la carga lo exige    |
| Tipos de anticipo y reglas de notificación **como datos configurables** | Cada empresa tiene políticas y áreas distintas                                          | Reglas escritas en el código              |
| **Multiempresa** con aislamiento por empresa en cada consulta           | Un solo despliegue atiende a varias empresas                                            | Una base de datos por empresa             |
| Eliminación lógica (desactivación)                                      | Conserva historial y auditoría                                                          | Borrado físico                            |
| Auditoría inmutable                                                     | Trazabilidad por el manejo de datos sensibles                                           | Logs editables                            |

### 7.2 Contenedores

```
Usuarios (navegador en computador o celular)
        │ HTTPS
        ▼
Aplicación Web (React, responsive)
        │ REST/JSON + JWT
        ▼
API Backend (Node.js + Express, un módulo por épica) ──▶ Almacén de documentos (bucket S3, cifrado)
        │ lee/escribe; encola avisos
        ▼
Base de datos (PostgreSQL, incluye la cola de trabajos)
        ▲ toma avisos pendientes
        │
Worker de notificaciones ──▶ Servicio de correo (externo)
```

**Cómo se despliega.** En local, Docker Compose levanta cada contenedor por separado (web, API,
worker, PostgreSQL y Mailpit como correo de pruebas; los soportes cifrados van a PostgreSQL). En producción (Render,
plan gratuito) la API, la web y el worker van en **un solo contenedor** (`Dockerfile.render`), y los
soportes cifrados se guardan en PostgreSQL. `main` se despliega solo cada vez que cambia. Detalle en
[MVP.md](MVP.md#5-cómo-está-conectado-todo).

### 7.3 Módulos y responsables

Cada caso de uso es un módulo del backend con su propia carpeta, rutas, servicios y pruebas.
**Los módulos se comunican solo a través de los contratos.**

| Módulo                          | Responsable      | Responsabilidades                                                                                                        | Consume de                                                            |
| ------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| CU-01 Solicitudes               | Mario Sánchez    | Planilla digital, soportes, procesamiento automático, máquina de estados, aprobación, instrucción y confirmación de pago | Empleados (saldos), Empresas (tipos, roles), Notificaciones (eventos) |
| CU-02 Empresas + seguridad      | Marcel Garavito  | Empresas, tipos de anticipo, reglas de notificación, usuarios y roles, autenticación, consentimiento y auditoría         | —                                                                     |
| CU-03 Empleados                 | Miguel Goncalves | Empleados, importación CSV, cálculo de garantía y saldo disponible                                                       | Empresas (roles), Solicitudes (montos pagados y comprometidos)        |
| CU-04 Notificaciones + reportes | José Berroterán  | Bandeja de avisos, cola y worker de correos, recordatorios, dashboard y reportes                                         | Empresas (reglas), Solicitudes (eventos y datos)                      |

### 7.4 Stack tecnológico

| Capa             | Tecnología                                   | Justificación                                                   |
| ---------------- | -------------------------------------------- | --------------------------------------------------------------- |
| Frontend         | React, responsive                            | Una base de código para computador y celular                    |
| Backend          | Node.js + Express + TypeScript               | Un solo lenguaje de punta a punta; tipos compartidos            |
| Base de datos    | PostgreSQL                                   | Integridad referencial, permisos por tabla y soporte de la cola |
| Cola de trabajos | pg-boss                                      | Avisos asíncronos con reintentos sin infraestructura adicional  |
| Documentos       | Almacenamiento de objetos (S3 o equivalente) | Soportes cifrados, separados de la base                         |
| Autenticación    | JWT con roles                                | Estándar para APIs REST                                         |
| Pruebas          | Jest, Supertest, Postman y k6                | Unitarias, de endpoints, de integración y de carga              |
| Entorno y CI/CD  | Docker Compose y GitHub Actions              | Entorno reproducible; pruebas en cada Pull Request              |

### 7.5 Modelo de datos

| Entidades                                                 | Módulo dueño | Notas                                             |
| --------------------------------------------------------- | ------------ | ------------------------------------------------- |
| Empresa, TipoDeAnticipo, ReglaDeNotificacion              | CU-02        | Perfil grande o pyme; reglas por evento y rol     |
| Usuario, Consentimiento, RegistroDeAuditoria              | CU-02        | Auditoría sin permisos de modificación ni borrado |
| Empleado, SaldoDisponible                                 | CU-03        | El empleado incluye el área para los reportes     |
| SolicitudDeAnticipo, SoporteDocumental, InstruccionDePago | CU-01        | Se guardan el monto solicitado y el aprobable     |
| Notificacion                                              | CU-04        | Estado de envío y marca de lectura                |

El diagrama completo, los atributos y la máquina de estados están en
[modelo-de-datos.md](modelo-de-datos.md).

### 7.6 Contratos entre módulos (API)

Se definieron en el Sprint 0 y se publican como especificación OpenAPI
([`docs/api/openapi.yaml`](api/openapi.yaml)). **Cada módulo desarrolla contra mocks de los
demás** hasta que la implementación real esté lista.

| Endpoint                              | Método      | Módulo | Propósito                                       |
| ------------------------------------- | ----------- | ------ | ----------------------------------------------- |
| `/empresas`                           | POST, GET   | CU-02  | Registrar y consultar empresas                  |
| `/empresas/{id}`                      | PUT, DELETE | CU-02  | Modificar o desactivar una empresa              |
| `/empresas/{id}/tipos-anticipo`       | GET, PUT    | CU-02  | Consultar y configurar tipos de anticipo        |
| `/empresas/{id}/reglas-notificacion`  | GET, PUT    | CU-02  | Consultar y configurar destinatarios por evento |
| `/auth/login`                         | POST        | CU-02  | Autenticar y emitir el token                    |
| `/empleados`                          | POST, GET   | CU-03  | Registrar y listar empleados (paginado)         |
| `/empleados/{id}`                     | PUT, DELETE | CU-03  | Modificar o desactivar un empleado              |
| `/empleados/importar`                 | POST        | CU-03  | Importar empleados desde CSV                    |
| `/empleados/{id}/saldos`              | GET         | CU-03  | Saldo disponible por tipo de anticipo           |
| `/solicitudes`                        | POST, GET   | CU-01  | Crear solicitud y listar con filtros (paginado) |
| `/solicitudes/{id}/soportes`          | POST        | CU-01  | Adjuntar un soporte                             |
| `/solicitudes/{id}/enviar`            | POST        | CU-01  | Enviar y procesar automáticamente               |
| `/solicitudes/{id}/decision`          | PATCH       | CU-01  | Aprobar o rechazar con motivo                   |
| `/solicitudes/{id}/confirmacion-pago` | POST        | CU-01  | Registrar la confirmación del pago              |
| `/notificaciones`                     | GET         | CU-04  | Bandeja del usuario autenticado                 |
| `/notificaciones/{id}/leida`          | PATCH       | CU-04  | Marcar como leída                               |
| `/reportes/anticipos`                 | GET         | CU-04  | Datos por total, tipo, empleado, área y periodo |

En el Sprint 0 se agregaron los endpoints que faltaban para cubrir requisitos del MVP (usuarios,
consentimiento, recuperación de clave, cancelación, dashboard, etc.); la lista está en
[sprint-0.md](sprints/sprint-0.md#decisiones-tomadas-en-el-sprint-0), decisión D-07.

**Eventos internos:** Solicitudes publica `solicitud_en_revision`, `solicitud_aprobada`,
`solicitud_rechazada` y `pago_confirmado` (y `solicitud_cancelada`, agregado en el Sprint 0).
Notificaciones los consume, resuelve los destinatarios con las reglas de la empresa y encola los
correos. **Así, Solicitudes no necesita saber quién debe enterarse de cada evento.**

### 7.7 Seguridad y protección de datos

- JWT y control de acceso por rol como middleware común a todos los módulos.
- **Filtro obligatorio por empresa en cada consulta**, verificado con pruebas automatizadas.
- Soportes cifrados en reposo; descarga solo para su dueño y RRHH de su empresa.
- Consentimiento explícito del empleado antes de su primera solicitud.
- Auditoría de inicios de sesión, cambios de estado, cambios de configuración y descargas de soportes.
- Controles ajustables a la política de datos de cada cliente (la empresa de validación usa estándares ISO).

### 7.8 Rendimiento y escalabilidad

- Listados paginados e índices por empresa, estado y fecha en solicitudes y notificaciones.
- Correos fuera de la petición del usuario (cola + worker).
- **Saldos precalculados** y actualizados por evento, no recalculados en cada consulta.
- Generador de datos simulados: 50 empleados para demos y 5.000 empleados con 50.000 solicitudes
  para las pruebas de carga con k6 (`npm run datos:demo` / `npm run datos:carga`).

---

## 8. Organización del desarrollo

### 8.1 Metodología

**Scrum adaptado** a un equipo que estudia y trabaja: sprints de dos semanas, planificación al
inicio, **daily asíncrona por mensaje**, revisión con demostración al cierre y retrospectiva breve.
**Mario Sánchez es Product Owner** y contacto con la empresa de validación, que revisará cada
versión. El rol de **Scrum Master rota por fase**.

**Definición de terminado:** una historia está terminada cuando cumple sus criterios de
aceptación, tiene pruebas automatizadas que pasan, fue revisada en un Pull Request por otro
integrante y está integrada en `develop` sin romper otros módulos.

### 8.2 Cronograma

A pedido de la profesora, los tres primeros sprints se unieron en uno de dos semanas para
entregar el **MVP el 6 de octubre de 2026**. Según el plan de evaluación del curso, la segunda
entrega del proyecto es el **3 de noviembre (semana 8)**: la **iteración 2** se reduce a dos
sprints. Lo que no cabe ahí (viáticos, recordatorios, 2FA, pruebas de carga, revisión OWASP y
pruebas de usabilidad) queda para las entregas siguientes, que se planificarán más adelante.

| Sprint | Semanas | Fechas         | Objetivo                                                                                                                                                                                                                                                        | Hito                        |
| ------ | ------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 0      | 1–2     | 15/09 al 22/09 | Levantamiento (completado), requisitos, modelo de datos, repositorio, CI, mocks y generador de datos                                                                                                                                                            | Modelo congelado            |
| 1      | 3–4     | 23/09 al 06/10 | **MVP completo:** autenticación y roles, empresas, empleados con cálculo de saldo, solicitud de punta a punta (borrador, soportes, procesamiento automático, aprobación, instrucción y confirmación de pago), bandeja de avisos, correos asíncronos y dashboard | **v1.0 MVP** (6 de octubre) |
| 2      | 5–6     | 07/10 al 20/10 | Cerrar lo que falte del MVP, reembolso por jornada extendida, importación CSV y recálculo de saldos                                                                                                                                                             | —                           |
| 3      | 7–8     | 21/10 al 03/11 | Aprobadores y destinatarios por empresa, reportes exportables y consulta de auditoría                                                                                                                                                                           | **v2.0** (3 de noviembre)   |
| —      | 9–14    | Por definir    | Viáticos, recordatorios, 2FA, pruebas de carga, revisión OWASP, pruebas de usabilidad (SUS) y documentación final                                                                                                                                               | Entregas tercera a quinta   |

Semanas con menos capacidad: la revisión del Brief (semana 5) y el primer examen (22 de octubre,
semana 6). En GitHub, cada sprint es un _milestone_ con sus issues.

### 8.2.1 Brief v1.1: épicas, historias y sprints (15/10/2026)

Con las observaciones de la profesora, el Brief v1.1 deja **dos sprints** y ordena el producto en
cuatro épicas por importancia, cada una con dos historias cortas por sprint. Los casos de uso de
esta guía siguen valiendo como detalle de requisitos; las épicas los agrupan así:

| Épica del Brief v1.1      | Casos de uso y módulo                  | Sprint 1 (MVP)                              | Sprint 2                                       |
| ------------------------- | -------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Gestión de solicitudes    | CU-01 (`solicitudes`)                  | Crear solicitud · Aprobar solicitud         | Pagar solicitud · Consultar solicitudes        |
| Gestión de notificaciones | CU-04 (`notificaciones`)               | Crear notificación · Consultar notificación | Modificar notificación · Eliminar notificación |
| Gestión de empleados      | CU-03 (`empleados`)                    | Registrar empleado · Consultar empleado     | Modificar empleado · Eliminar empleado         |
| Gestión de empresas       | CU-02 (`empresas`, acceso y seguridad) | Registrar empresa · Consultar empresa       | Modificar empresa · Eliminar empresa           |

- **Notificaciones:** en el Brief son las que RRHH envía a todo el personal. Los avisos de cada
  solicitud (RF-NOT-01 a RF-NOT-06) siguen funcionando y pertenecen a la épica de solicitudes.
- **Reportes:** no son un entregable. El dashboard (RF-REP-01) pasa a ser «Consultar solicitudes»
  y RF-REP-02 se cubre con las consultas de cada épica.
- **Acceso por rol:** el administrador de la plataforma solo gestiona empresas; RRHH consulta su
  empresa y sus tipos de anticipo, pero no los cambia.

El plan vigente del Sprint 2 está en [docs/sprints/sprint-2.md](sprints/sprint-2.md).

### 8.3 Plan de entregas

Las entregas del proyecto siguen el plan de evaluación del curso (septiembre 2026 – febrero 2027):

| Entrega del curso | Fecha (semana)            | Peso | Qué entregamos                                                                                                                                                                                                           |
| ----------------- | ------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primera ✅        | 6 de octubre (4)          | 3    | **Brief** y **v1.0 — MVP** (entregado, en producción en https://alfa-oocs.onrender.com): anticipo de prestaciones de punta a punta, con empresas, empleados con saldo, aprobación, confirmación de pago y notificaciones |
| Segunda           | 3 de noviembre (8)        | 12   | **v2.0 — Iteración 2**: jornada extendida, carga de empleados por CSV, aprobadores y destinatarios por empresa, reportes exportables y consulta de auditoría                                                             |
| Tercera           | 10 y 12 de noviembre (9)  | 9    | Por definir                                                                                                                                                                                                              |
| Cuarta            | 1 de diciembre (12)       | 13   | Por definir                                                                                                                                                                                                              |
| Quinta            | 15 y 17 de diciembre (14) | 8    | Por definir                                                                                                                                                                                                              |

### 8.4 Estimación de esfuerzo

| Módulo                          | Responsable      | MVP | Iteración 2 | Total aprox. |
| ------------------------------- | ---------------- | --- | ----------- | ------------ |
| CU-01 Solicitudes               | Mario Sánchez    | 36% | 31%         | ~33%         |
| CU-02 Empresas + seguridad      | Marcel Garavito  | 24% | 23%         | ~23%         |
| CU-03 Empleados                 | Miguel Goncalves | 20% | 20%         | ~20%         |
| CU-04 Notificaciones + reportes | José Berroterán  | 20% | 26%         | ~24%         |

La columna de la iteración 2 es una estimación de lo que queda hasta el final del proyecto, incluidas las entregas por definir.

**CU-01 está en la ruta crítica**, porque depende de los saldos de CU-03 y de los roles de CU-02.
Por eso trabajó contra mocks desde el primer día del MVP.

### 8.5 Control de versiones e integración

- Repositorio único en GitHub con **`main` protegida** y **`develop` como rama de integración**; ramas por historia.
- **Revisión cruzada obligatoria:** Solicitudes ↔ Empleados (comparten saldos) y Empresas ↔ Notificaciones (comparten reglas y roles).
- GitHub Actions ejecuta el linter y todas las pruebas en cada Pull Request; **un fallo bloquea el merge**.
- Cada versión se etiqueta al fusionar `develop` en `main`: v1.0 (MVP, 6 de octubre), v2.0 (iteración 2, 3 de noviembre) y las que definan las entregas siguientes.

Los detalles prácticos (nombres de ramas, cómo abrir un PR, cómo evitar y resolver conflictos)
están en [CONTRIBUTING.md](../CONTRIBUTING.md).

### 8.6 Estrategia de pruebas

- **Unitarias:** cálculo de garantía y saldo, y reglas de monto aprobable, con 90% de cobertura.
- **De integración:** una aprobación genera la instrucción de pago y los avisos correctos según el perfil de la empresa.
- **De carga:** k6 con 200 usuarios simultáneos sobre los datos simulados.
- **De aceptación:** los casos de la [sección 9.1](#91-casos-de-prueba-de-reglas-de-negocio).

---

## 9. Validación y criterios de éxito

### 9.1 Casos de prueba de reglas de negocio

Estos casos son los **criterios de aceptación** que el sistema tiene que cumplir. Los mocks del
Sprint 0 usan exactamente estos datos.

| Caso                         | Datos de entrada                                                | Resultado esperado                           |
| ---------------------------- | --------------------------------------------------------------- | -------------------------------------------- |
| Monto dentro del tope        | Garantía 1.000,00; sin anticipos; solicita 500,00               | En Revisión; aprobable 500,00                |
| Monto igual al tope          | Garantía 1.000,00; sin anticipos; solicita 750,00               | En Revisión; aprobable 750,00                |
| Monto sobre el tope          | Garantía 1.000,00; sin anticipos; solicita 900,00               | En Revisión; aprobable **ajustado a 750,00** |
| Anticipo previo pagado       | Garantía 1.000,00; pagado 300,00; solicita 600,00               | Aprobable 450,00                             |
| Solicitud abierta simultánea | Garantía 1.000,00; otra en revisión por 400,00; solicita 400,00 | Aprobable 350,00                             |
| Saldo cero                   | Tope ya consumido                                               | No puede enviarse                            |
| Sin presupuesto              | Causal salud sin presupuesto                                    | No puede enviarse                            |
| Causal no permitida          | Causal fuera del Art. 144                                       | Rechazada por el sistema                     |
| Avisos en empresa grande     | RRHH aprueba                                                    | Avisos a Tesorería, Finanzas y empleado      |
| Avisos en pyme               | RRHH aprueba                                                    | Avisos a Administración, Gerencia y empleado |
| Aislamiento                  | RRHH de la empresa A consulta un empleado de la B               | Acceso denegado (403)                        |
| Desactivar empleado          | Empleado con solicitudes pagadas                                | Queda inactivo; su historial se conserva     |

### 9.2 Validación con usuarios

Antes de la entrega final (fecha por definir), empleados y RRHH de la empresa de validación (o compañeros que simulen
esos roles) usan el sistema y responden el cuestionario **System Usability Scale (SUS)** de 10
ítems, sin modificarlo. **Meta: 68 puntos o más.** Se mide además el tiempo para completar una
solicitud y el tiempo de la solicitud a la decisión, comparado con la línea base de más de dos semanas.

### 9.3 Criterios de éxito del proyecto

- Ninguna solicitud se aprueba por encima del monto disponible ni sin los soportes requeridos.
- El tiempo de la solicitud a la decisión de RRHH baja claramente frente a las más de dos semanas actuales.
- Cada actor recibe el aviso que le corresponde en cada evento de la solicitud.
- Los usuarios de prueba califican la usabilidad con 68 puntos o más en la escala SUS.

---

## 10. Supuestos, restricciones y riesgos

**Supuestos y restricciones**

- Las reglas se basan en los Arts. 142 y 144 de la LOTTT; las causales que acepta la empresa de
  validación coinciden con las del Art. 144.
- **Se trabaja con datos simulados; no se usan datos reales de empleados.**
- El sistema debe soportar alto volumen y funcionar en computador y celular.
- El tratamiento de datos respeta las políticas de protección de datos del cliente.
- El equipo estudia y trabaja en paralelo: el alcance se prioriza para proteger el MVP.

**Riesgos técnicos**

| Riesgo                                 | Mitigación                                                      |
| -------------------------------------- | --------------------------------------------------------------- |
| Alcance mayor que el tiempo disponible | Priorización MoSCoW; lo "Could" se descarta primero             |
| CU-01 bloqueado por dependencias       | Contratos y mocks desde el Sprint 0                             |
| Error en el cálculo de montos          | Pruebas exhaustivas de casos borde y revisión cruzada con CU-03 |
| Avisos perdidos por fallas de correo   | Cola con reintentos y bandeja en la app como respaldo           |
| Degradación con alto volumen           | Paginación, índices y pruebas de carga antes de cada versión    |

A nivel de producto, el principal riesgo es que la adopción dependa de integrarse con la nómina
de cada empresa; en el alcance académico se mitiga con la carga por CSV.

**Próximos pasos**

- Confirmar con la empresa de validación el estándar ISO de su política de datos (issue #8).
- Desarrollar el MVP (semanas 3 y 4) y presentarlo el 6 de octubre a la profesora y a la empresa de validación.
- Ejecutar la iteración 2 (semanas 5 a 8) y entregar la v2.0 el 3 de noviembre.
- Planificar las entregas tercera a quinta y aplicar la validación con usuarios antes de la entrega final.

---

## Anexo A — Respuestas del levantamiento

Respuestas de la empresa de validación. Las preguntas sin respuesta (acceso único, forma de pago
del reembolso) se consideraron no determinantes para el alcance.

| Tema              | Pregunta                                            | Respuesta                                                                                 |
| ----------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Empresa           | Empleados del área piloto                           | Unos 50; los datos pueden simularse                                                       |
| Empresa           | Sistema de nómina                                   | WinLedger                                                                                 |
| Empresa           | ¿Datos centralizados o en hojas de cálculo?         | Ambos; se centralizan en WinLedger                                                        |
| Empresa           | Áreas que participan en la aprobación               | Más de 30 personas: RRHH, Finanzas y Tesorería. Pequeñas: RRHH, Administración y Gerencia |
| Prestaciones      | Solicitudes al mes                                  | Bastantes; la aplicación debe soportar alto volumen                                       |
| Prestaciones      | ¿El monto de la garantía justifica pedir anticipos? | Depende de la empresa; en esta, en teoría, sí                                             |
| Prestaciones      | ¿Se descuentan anticipos previos?                   | Sí                                                                                        |
| Prestaciones      | Causales aceptadas                                  | Las del Art. 144                                                                          |
| Prestaciones      | Soportes exigidos                                   | Formato de solicitud (planilla física) y un presupuesto                                   |
| Prestaciones      | Tiempo de la solicitud al pago                      | Más de dos semanas                                                                        |
| Prestaciones      | Motivo de rechazo más común                         | Requisitos incompletos, en especial el presupuesto                                        |
| Jornada extendida | ¿Existe política de reembolso de comida?            | Sí                                                                                        |
| Jornada extendida | Comprobante                                         | Factura, recibo o presupuesto                                                             |
| Alimentación      | Forma de entrega                                    | Bono mediante Tebca, Todoticket u Omega                                                   |
| Alimentación      | ¿Existe el "anticipo de alimentación"?              | No existe                                                                                 |
| Proceso           | Canal actual de solicitud                           | Correo                                                                                    |
| Proceso           | ¿Qué pasa si se excede el tope?                     | No se rechaza; se paga lo disponible                                                      |
| Proceso           | ¿Quién ejecuta el pago?                             | La contabilidad de la empresa o el fideicomiso (con plazos bancarios)                     |
| Reportes          | Reportes actuales                                   | Reportes de nómina                                                                        |
| Reportes          | Cortes indispensables                               | Todos: total, por tipo, por empleado y por área                                           |
| Técnico           | Política de protección de datos                     | Sí, basada en normativas y estándares ISO                                                 |
| Técnico           | Dispositivos                                        | Computador y celular                                                                      |
| Cierre            | Prioridad de tipos de anticipo                      | Prestaciones sociales; luego viáticos o jornada extendida                                 |
| Cierre            | ¿Revisarían el MVP por fase?                        | Sí                                                                                        |
| Cierre            | Otros trámites con carga administrativa             | Solicitud de vacaciones y de préstamos                                                    |

---

## Anexo B — Visión a futuro: ALFA Autogestión

> **No forma parte del proyecto académico** ni de sus entregables, y no cambia el alcance.
> Documenta hacia dónde podría crecer ALFA si la validación del MVP es positiva. **No se
> construye nada de este anexo durante el semestre.**

**Visión:** pasar de "gestionar anticipos de ley" a **"autogestión de trámites del empleado"**:
cualquier solicitud que hoy se le hace a RRHH por correo, hoja de cálculo o de palabra se
convierte en un trámite digital con reglas, soportes, aprobaciones y trazabilidad. El anticipo de
prestaciones sería el primer trámite de un catálogo más amplio, porque RRHH recibe todos los
meses constancias, vacaciones, reembolsos y cambios de datos con los mismos problemas.

**Trámites candidatos:** constancia de trabajo (baja complejidad, prioridad alta), reembolso de
gastos, vacaciones y permisos (pedido por la empresa de validación), viáticos, anticipo de
utilidades, préstamos a empleados (también pedido por la empresa), actualización de datos y
consulta de recibos.

**Idea de arquitectura:** un **motor de trámites configurable**, donde un trámite nuevo se agrega
por configuración y no por código: catálogo de tipos de trámite, formularios dinámicos, motor de
reglas con "paquetes legales" por país, aprobaciones multinivel, acciones de salida (constancia
PDF, instrucción de pago, novedad de nómina) e integraciones (nómina, SSO, firma electrónica, ERP).

**Por qué nos importa hoy:** varias decisiones del proyecto ya dejan la puerta abierta sin
agregar trabajo, y por eso hay que respetarlas al programar:

- Los tipos de anticipo son **datos configurables** (topes, causales, soportes), no reglas en el código.
- La **máquina de estados es genérica** y sirve para cualquier trámite con aprobación.
- Las reglas de notificación por evento y rol son configurables por empresa.
- La auditoría y el control por rol son **servicios transversales**, no lógica de un módulo.
- El aislamiento entre empresas existe desde el MVP.
- Los contratos entre módulos permiten agregar módulos sin rediseñar los existentes.

**Modelo de negocio futuro:** planes Básico (anticipos, reembolsos simples, avisos, auditoría y
reportes; pymes), Profesional (más constancias, vacaciones, viáticos y flujos multinivel) y
Empresarial (más integraciones, reglas multipaís y soporte dedicado).

**Hoja de ruta:** 0) proyecto académico (v2.0 y SUS ≥ 68) → 1) piloto real de 3 meses → 2) entre 3 y 5 empresas pagando → 3) agregar los 2 o 3 trámites más pedidos → 4) expansión
regional. No se pasa de etapa sin cumplir su criterio.

**Referencias de mercado:** Minu (México), DailyPay y Earnin (EE. UU.), Cashea (Venezuela), y
plataformas de RRHH como Buk y Factorial.
