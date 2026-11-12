# ALFA como producto: propuesta de valor y contexto 2026

**Para:** quien presente ALFA a una empresa, a un fideicomiso o a un inversionista.
**Actualizado:** 25 de octubre de 2026 · **Responsable:** Mario Sánchez

## 1. El problema, en una frase

En Venezuela, el anticipo de prestaciones sociales es un derecho de ley (Art. 144 LOTTT) que hoy
se tramita en papel: planilla impresa, presupuesto que se pierde, correos entre RRHH, Tesorería y
el trabajador, y **más de dos semanas de espera**. En la empresa con la que validamos (unos 50
trabajadores, nómina en WinLedger) el rechazo más común era «falta el presupuesto».

## 2. Qué hace ALFA

ALFA es la plataforma web donde el trabajador pide su anticipo, el sistema valida y ajusta el
monto a la ley, RRHH decide, Tesorería paga y cada área se entera sola. Cuatro épicas:

| Épica                     | Lo que resuelve                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Gestión de solicitudes    | Planilla digital, presupuesto adjunto, monto aprobable calculado antes de enviar, aprobación, pago y constancia       |
| Gestión de notificaciones | Avisos de cada paso a quien le toca, y notificaciones de RRHH a todo el personal                                      |
| Gestión de empleados      | Nómina en ALFA con la garantía y el saldo disponible de cada trabajador, exactos al céntimo (Arts. 142 y 144)         |
| Gestión de empresas       | Cada empresa con sus reglas, sus usuarios y sus datos aislados; el administrador de la plataforma solo las da de alta |

## 3. Qué gana cada quien

| Quién                 | Antes                                                    | Con ALFA                                                                                        |
| --------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Trabajador            | Pide por correo, no sabe cuánto le toca ni en qué va     | Ve su saldo, pide desde el celular, sigue el recorrido y descarga la constancia del pago        |
| Administrador de RRHH | Revisa planillas incompletas y calcula saldos a mano     | Recibe la solicitud completa, con el monto ya ajustado a la ley; decide en minutos              |
| Tesorería             | Se entera tarde y pide los datos del pago                | Recibe la instrucción con monto y canal; registra la referencia; exporta los pendientes a Excel |
| Finanzas / Gerencia   | Pide reportes y espera                                   | Consulta en vivo por estado, tipo, empleado y fechas, con los tiempos de respuesta, y exporta   |
| La empresa            | Riesgo legal: montos fuera del 75 %, causales no válidas | Cumplimiento automático de los Arts. 142 y 144, auditoría inmutable de cada paso                |

## 4. Los números que vende ALFA

Los mide la propia aplicación en «Consultar solicitudes» (tiempos del recorrido):

- **Tiempo de respuesta de RRHH**: horas entre el envío y la decisión. Antes: días o semanas.
- **Tiempo hasta el pago**: horas entre el envío y el pago registrado. Antes: más de dos semanas.
- **Atendidas en menos de 48 h** y **pendientes con más de 48 h**: la señal de alerta para RRHH.
- **Cero rechazos por presupuesto faltante**: ALFA no deja enviar sin el soporte.
- **Cero montos fuera de la ley**: el aprobable nunca supera el 75 % de la garantía (RN-02, RN-04).

## 5. Contexto legal y económico (octubre de 2026)

Lo que un comprador va a preguntar, con lo que se sabe hoy y sus fuentes:

**¿Los anticipos van a pasar a formar parte del sueldo?** No hay ninguna norma ni proyecto que
diga eso. Lo que existe es un debate sobre **reformar el régimen de prestaciones**:

- Fedecámaras insiste en cambiar el método de cálculo de las prestaciones (eliminar la
  retroactividad del Art. 142 c) como condición para subir salarios, y habla de una posible
  «Ley de Consensos Laborales» ([Tal Cual](https://talcualdigital.com/noticias/fedecamaras-reitera-la-necesidad-de-revisar-el-metodo-de-calculo-de-prestaciones-sociales/),
  [El Pitazo](https://elpitazo.net/economia/fedecamaras-reitera-la-necesidad-de-revisar-el-metodo-de-calculo-de-prestaciones-sociales-hay-que-buscar-un-equilibrio/),
  [AMS Abogados](https://amsabogados.org/fedecamaras-pica-adelante-y-propone-reformar-el-regimen-de-prestaciones-sociales-en-venezuela/)).
- El 19 de octubre de 2026 hubo una mesa en Miraflores con Fedecámaras, Fedeindustria y las
  centrales sindicales; el Gobierno anunció «resultados de las mesas de consenso laboral» para
  **noviembre de 2026** ([Bloomberg Línea](https://www.bloomberglinea.com/latinoamerica/venezuela/delcy-rodriguez-anticipa-anuncios-laborales-para-noviembre-y-plantea-remuneraciones-por-encima-del-pib-en-2027/),
  [El Diario](https://eldiario.com/2026/10/22/de-la-retroactividad-al-futuro-la-reforma-laboral-que-venezuela-no-puede-seguir-aplazando/)).
- La propuesta que circula (columna de El Diario, 22/10/2026): un «corte de cuenta» de las
  prestaciones acumuladas y, hacia el futuro, **solo la garantía trimestral depositada en un
  fideicomiso o fondo individual**, con los bonos convirtiéndose gradualmente en salario.
- Hoy el salario mínimo legal sigue en Bs. 130 y el «ingreso mínimo integral» es de US$ 240,
  compuesto por bonos **sin incidencia** en prestaciones ([Nayma Consultores](https://naymaconsultores.com/ingreso-minimo-integral-indexado-a-doscientos-cuarenta-dolares/),
  [Bloomberg Línea](https://www.bloomberglinea.com/latinoamerica/venezuela/como-se-pagara-el-salario-minimo-2026-en-venezuela-aumento-funcionara-con-bonos/)).
- El Art. 144 (anticipo de hasta el 75 % de la garantía, para vivienda, hipoteca, educación y
  salud) está vigente y no aparece en ninguna propuesta de cambio
  ([texto oficial, MPPPST](https://www.mpppst.gob.ve/mpppstweb/wp-content/uploads/2014/03/LEY_ORGANICA_DEL_TRABAJO_LOS_TRABAJADORES_Y_LAS_TRABAJADORAS.pdf);
  ver [docs/verificacion-lottt.md](verificacion-lottt.md)).

**Qué significa para ALFA.** Los dos escenarios le favorecen:

1. **Si la reforma elimina la retroactividad y deja la garantía trimestral**, el sistema queda
   exactamente como ALFA ya lo modela: un saldo por trabajador que crece cada trimestre y del que
   se anticipa hasta el 75 %. Las empresas que hoy acreditan en contabilidad tendrán que llevar
   esa cuenta con precisión; ALFA ya la lleva.
2. **Si los bonos pasan a ser salario**, el salario integral sube, la garantía sube y los anticipos
   se vuelven montos relevantes para el trabajador: más solicitudes, más necesidad de orden.

Y si no cambia nada, el Art. 144 sigue vigente y el trámite en papel sigue tardando semanas.

## 6. Lo que ya está construido (octubre de 2026)

- MVP en producción desde el 6 de octubre (https://alfa-oocs.onrender.com), con más de 1.100
  pruebas automáticas e integración continua.
- Sprint 2 (segunda entrega, 3 de noviembre): notificaciones de RRHH al personal, consulta de
  solicitudes con totales y tiempos de respuesta, exportación a Excel, constancia del anticipo en
  PDF, recorrido de cada solicitud con fechas y duraciones, acceso por rol más estricto y bajas
  con confirmación.

## 7. Hacia dónde puede crecer (ideas con valor para el negocio)

| Idea                                              | Para quién         | Qué resuelve                                                                                 |
| ------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| Archivo de pago masivo para el banco              | Tesorería          | Pagar todas las instrucciones del día con un solo archivo (la exportación es el primer paso) |
| Referencia en dólares a la tasa BCV               | Todos              | En Venezuela se piensa en dólares; los montos legales siguen en bolívares                    |
| Recordatorios de pendientes y avisos por WhatsApp | RRHH, trabajador   | Que nada quede sin respuesta más de 48 h                                                     |
| Carga de la nómina desde WinLedger o CSV          | RRHH               | Empezar en un día, sin registrar uno a uno                                                   |
| Portal para el fideicomiso                        | Banco fiduciario   | Que el fideicomiso reciba las instrucciones y responda sin correos                           |
| Proyección «cuánto tendré disponible»             | Trabajador         | Planificar un anticipo para vivienda o estudios con meses de anticipación                    |
| Reembolso por jornada extendida y viáticos        | Todos              | Los otros anticipos de ley, con el mismo recorrido (ya previstos en el Brief)                |
| Panel multiempresa para el administrador          | ALFA como servicio | Vender ALFA a varias empresas con la misma instalación (ya aisladas por RN-13)               |

## 8. Cómo vender ALFA en dos minutos

> «Hoy un trabajador espera más de dos semanas por un anticipo que la ley le garantiza, y RRHH
> calcula a mano cuánto le toca. Con ALFA pide desde el celular, el monto sale calculado según la
> LOTTT, RRHH aprueba en minutos, Tesorería paga con la instrucción en pantalla y cada área se
> entera sola. Todo queda auditado, la empresa cumple la ley sin esfuerzo y Finanzas lo ve en vivo.
> Y cuando la reforma laboral deje solo la garantía trimestral en fideicomiso, ALFA ya lleva esa
> cuenta.»
