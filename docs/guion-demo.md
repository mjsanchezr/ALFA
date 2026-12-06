# Guion de la demo del MVP (v1.0)

Guion para presentar **todas las funcionalidades del MVP** en unos **15 minutos**, con varios
usuarios abiertos a la vez. La idea es que se vea, en pantallas distintas, que **lo que hace un
usuario aparece solo en la pantalla de los demás**, sin recargar.

- Aplicación: **https://alfa-oocs.onrender.com**
- Clave de todos los usuarios: **`Alfa2026!`**
- Guía completa (usuarios, conexiones, límites): [MVP.md](MVP.md)

---

## 1. Qué se necesita

### Pantallas

Hacen falta **4 ventanas del navegador a la vista al mismo tiempo**, una por rol. Un usuario
distinto en cada ventana permite ver el tiempo real.

| Ventana | Usuario                                          | Rol                   | Abre en                       | Para qué                                 |
| ------- | ------------------------------------------------ | --------------------- | ----------------------------- | ---------------------------------------- |
| **A**   | `leticia.rosales.benavides@industrias-demo.demo` | Empleado              | Mis solicitudes               | Pide el anticipo y ve cómo avanza        |
| **B**   | `rrhh@industrias-demo.demo`                      | Administrador de RRHH | Bandeja de RRHH (Por revisar) | Recibe, revisa y decide                  |
| **C**   | `tesoreria@industrias-demo.demo`                 | Tesorería             | Pagos por confirmar           | Recibe la instrucción y confirma el pago |
| **D**   | `finanzas@industrias-demo.demo`                  | Finanzas              | Dashboard                     | Ve los totales cambiar en vivo           |

Para escenas cortas, al final, se reutiliza una ventana (cerrando sesión y entrando con otro usuario):

| Usuario                                      | Escena                         |
| -------------------------------------------- | ------------------------------ |
| `carmen.espinosa.ochoa@industrias-demo.demo` | Rechazo con motivo (escena 6)  |
| `rrhh@comercial-pyme-demo.demo`              | Aislamiento entre empresas (8) |
| `administracion@comercial-pyme-demo.demo`    | Nombres de la pyme (8)         |
| `admin@alfa.demo`                            | Plataforma (9)                 |

### Cómo armarlas

**Opción recomendada: un computador conectado al proyector**, con las 4 ventanas en cuadrícula de 2 × 2:

```
┌──────────────────────┬──────────────────────┐
│  A · Empleado        │  B · RRHH            │
│  Mis solicitudes     │  Bandeja de RRHH     │
├──────────────────────┼──────────────────────┤
│  C · Tesorería       │  D · Finanzas        │
│  Pagos por confirmar │  Dashboard           │
└──────────────────────┴──────────────────────┘
```

- **Cada pestaña tiene su propia sesión**, así que las cuatro ventanas pueden ser del mismo
  navegador (Chrome). Abre cada una con **Cmd+N** (Mac) o **Ctrl+N** (Windows) y **escribe la
  dirección**. No dupliques una pestaña que ya tiene sesión: la copia entra con el mismo usuario.
- Acomódalas en cuadrícula:
  - en Mac, con el botón verde de la ventana (_Mosaico_) o la app Rectangle;
  - en Windows, con **Win + ←/→/↑/↓**.
- Pon el zoom en **80 %** (**Cmd/Ctrl + −**). Las pantallas son responsive: con menos ancho,
  las tablas se vuelven tarjetas y el menú pasa a una barra inferior.

**Opción alternativa: cada integrante con su equipo y su rol**, y el proyector mostrando la ventana
de quien está actuando:

| Integrante       | Ventana                                                  |
| ---------------- | -------------------------------------------------------- |
| Mario Sánchez    | B · RRHH                                                 |
| Marcel Garavito  | C · Tesorería                                            |
| Miguel Goncalves | A · Empleado (en el celular, para mostrar el responsive) |
| José Berroterán  | D · Finanzas                                             |

Es más realista, pero depende de la red de cada uno. Si se usa, **no apaguen la cuadrícula del
proyector**: deben verse los cambios llegar.

### Además

- Un **PDF, JPG o PNG pequeño** en el escritorio, para el presupuesto. Cualquiera sirve; mejor si
  dice "Presupuesto".
- Opcional: un **celular** con la aplicación abierta como empleado (escena 10).

---

## 2. Preparación (10 minutos antes)

1. **Despierta el servidor.** Abre https://alfa-oocs.onrender.com. El plan gratuito lo duerme
   tras 15 minutos sin visitas y la primera carga tarda **unos 50 segundos**. Hazlo con tiempo.
2. Abre las **4 ventanas** e inicia sesión en cada una con su usuario (tabla de arriba). Cada rol
   cae directo en su pantalla principal.
3. Revisa que cada ventana muestre:
   - **A:** "Mis solicitudes" con el botón **Nueva solicitud**.
   - **B:** "Bandeja de RRHH" en la pestaña **Por revisar**.
   - **C:** "Pagos por confirmar" en la pestaña **Pago instruido**.
   - **D:** "Dashboard de solicitudes" con el **Total**.
4. En **A**, ve a **Mi información** y **anota el disponible** de Leticia (alrededor de
   Bs. 39.900). Para mostrar el ajuste automático, en la escena 3 se pide un monto **mayor** que ese.
5. En **D**, **anota los números** de _En revisión_, _Pago instruido_ y _Pagada_, para que el
   público vea cómo suben.
6. Silencia las notificaciones del computador y cierra lo que no se use.

> Si un compañero ensayó antes con Leticia, su disponible será menor y tendrá solicitudes en la
> lista (Amalia, la del guion anterior, ya usó todo su tope en los ensayos). No pasa nada: el guion funciona igual. Si prefieres empezar en limpio, usa otro empleado
> sin solicitudes: RRHH los ve en **Empleados**.

---

## 3. El guion, escena por escena

En cada escena: **qué hacer**, **qué decir** y **qué debe cambiar solo** en las otras ventanas.
"Solo" significa sin tocar nada: **en 5 segundos o menos**.

### Escena 0 — Presentación (1 min) · sin tocar nada

> "Hoy un trabajador pide su anticipo de prestaciones por correo, con planillas en físico, y el
> trámite tarda más de dos semanas. ALFA lo hace en línea: el empleado solicita, el sistema valida
> según la LOTTT, RRHH aprueba, Tesorería paga y cada área se entera cuando le toca. Vamos a verlo
> con cuatro personas trabajando a la vez."

Señala la cuadrícula: Empleado, RRHH, Tesorería y Finanzas, cada uno con su propia barra lateral.

### Escena 1 — Entrada única y roles (1 min) · ventana A

1. En A, pulsa **Salir** (abajo en la barra lateral). Aparece el **inicio de sesión**, la única
   puerta de entrada.
2. Escribe la clave mal y pulsa **Ingresar** → mensaje de error.
3. Pulsa el **ojo** para mostrar la clave, corrígela y entra.

> "Cada rol entra directo a lo suyo. Fíjense en la barra lateral: el empleado ve sus solicitudes,
> RRHH ve la bandeja, los empleados y el dashboard, y Tesorería solo los pagos."

### Escena 2 — El empleado conoce su saldo (1 min) · ventana A

1. **Mi información** → sus datos y el saldo: **garantía acumulada**, **tope del anticipo (75 %)**,
   pagado, comprometido y **disponible**.

> "El saldo lo calcula ALFA con la LOTTT: 15 días de salario por trimestre más los días adicionales
> por antigüedad. El tope es el 75 % de la garantía (Art. 144), y el disponible descuenta lo ya
> pagado y lo que está en trámite."

### Escena 3 — El empleado pide el anticipo (2 min) · ventana A → mirar B

1. **Nueva solicitud** → _Tipo de anticipo_: Anticipo de prestaciones sociales · _Causal_:
   Atención médica y hospitalaria · _Monto solicitado_: **un monto mayor que el disponible** (por
   ejemplo **20.000**) → **Guardar y continuar**.
2. Se abre el borrador: el **monto aprobable quedó ajustado al disponible**.

   > "No la rechaza por pedir de más: la ajusta a lo que la ley le permite (RN-04)."

3. Pulsa **Enviar solicitud** **sin adjuntar nada**. ALFA muestra el resumen y pide confirmar →
   **Sí, enviar** → error: falta el presupuesto.

   > "Antes el rechazo más común era por requisitos incompletos. Ahora no deja enviar sin el
   > presupuesto (RN-07)."

4. En **Soportes**: _Tipo de soporte_ Presupuesto · _Archivo_ el PDF del escritorio → **Adjuntar**.
5. **Enviar solicitud** → **Sí, enviar** → queda **En revisión**, y ALFA genera la **planilla en
   PDF**.

**Debe cambiar solo:**

| Ventana | Qué aparece                                                        |
| ------- | ------------------------------------------------------------------ |
| **B**   | La solicitud de Leticia en **Por revisar**, arriba de la lista     |
| **B**   | En **Avisos**: "Nueva solicitud lista para revisión" (+1 sin leer) |
| **D**   | En el dashboard, **En revisión +1** y el total +1                  |

> "Nadie recargó: RRHH ya la tiene en su bandeja y Finanzas ya la ve en el dashboard."

### Escena 4 — RRHH revisa y aprueba (2 min) · ventana B → mirar A, C y D

1. En **B**, abre la solicitud de Leticia (clic en la fecha).
2. En **Soportes**, pulsa **Descargar** en el presupuesto y en la planilla generada por ALFA.

   > "Los documentos se guardan cifrados. Solo los ven el empleado y RRHH, y cada descarga queda
   > en la auditoría."

3. En **Decisión de RRHH**, elige el _Canal de pago_ (Contabilidad de la empresa) → **Aprobar por
   Bs. …**. Queda **Pago instruido**, con su **instrucción de pago**.

**Debe cambiar solo:**

| Ventana | Qué aparece                                                                                                    |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| **A**   | Si tiene abierta la solicitud: el estado pasa a **Pago instruido**. En **Avisos**: "Tu solicitud fue aprobada" |
| **C**   | La solicitud aparece en **Pagos por confirmar**. En **Avisos**: "Solicitud aprobada: pago por ejecutar"        |
| **D**   | Dashboard: **En revisión −1** y **Pago instruido +1**. En **Avisos**: "Solicitud aprobada"                     |

> "Con una sola aprobación se enteraron el empleado, Tesorería y Finanzas, cada uno con su
> mensaje. ALFA no mueve el dinero: emite la instrucción y la empresa paga por su canal."

### Escena 5 — Tesorería confirma el pago (1,5 min) · ventana C → mirar A y D

1. En **C**, abre la solicitud → _Referencia del pago_: `TRF-0001` · _Fecha del pago_: hoy →
   **Confirmar pago**. Queda **Pagada**.

**Debe cambiar solo:**

| Ventana | Qué aparece                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------- |
| **A**   | Estado **Pagada**. En **Avisos**: "Recibiste tu anticipo". En **Mi información**: _Pagado_ sube y _Disponible_ baja |
| **D**   | Dashboard: **Pago instruido −1** y **Pagada +1**. En **Avisos**: "Pago confirmado"                                  |
| **B**   | En la pestaña **Todas**, la solicitud aparece como Pagada                                                           |

> "De punta a punta, en un par de minutos y sin un solo correo manual. Antes eran más de dos semanas."

_Variante (si hay tiempo):_ en vez de confirmar, escribe en **¿No se pudo pagar? Describe la
incidencia** → **Registrar incidencia**. La solicitud sigue en Pago instruido, con la incidencia
anotada.

### Escena 6 — Rechazo con motivo (1,5 min) · ventanas A y B

1. En **A**, **Salir** y entra como `carmen.espinosa.ochoa@industrias-demo.demo`.
2. Crea una solicitud corta (monto pequeño), adjunta el presupuesto y **Enviar solicitud** →
   **Sí, enviar**.
3. En **B** aparece sola en **Por revisar**. Ábrela y, en _Motivo del rechazo (obligatorio)_,
   escribe "El presupuesto no corresponde a la causal" → **Rechazar**.

**Debe cambiar solo:** en **A**, el estado pasa a **Rechazada**, con el motivo, y llega el aviso
"Tu solicitud fue rechazada".

> "RRHH no puede rechazar sin explicar por qué (RN-08), y el empleado se entera al instante."

_Variante:_ antes de que RRHH decida, el empleado puede **Cancelar solicitud** desde el detalle. A
RRHH le llega "Solicitud cancelada por el empleado".

### Escena 7 — RRHH gestiona empleados (1,5 min) · ventana B

1. **Empleados** → **Registrar empleado**: _Cédula_ `V-31000001`, _Nombre completo_ "Empleado
   Demo", _Área_ Ventas, _Cargo_ Analista, _Salario integral mensual (Bs.)_ 1.500,00, _Fecha de ingreso_ hace
   unos años → **Guardar empleado**. ALFA muestra el resumen y pide confirmar → **Sí, registrar**.
2. Aparece en la lista. Pulsa el ícono **Ver saldo**: ALFA **ya calculó** su garantía, su tope y su
   disponible.
3. Pulsa **Editar**, sube el salario → **Guardar cambios** → el saldo se **recalcula** solo.

> "El saldo nunca se escribe a mano: se calcula con la ley cada vez que cambian el salario o la
> antigüedad, exacto al céntimo."

Si sobra tiempo, pulsa **Desactivar**: el empleado no se borra (su historial se conserva, RN-14),
pero ya no puede pedir anticipos.

### Escena 8 — Cada empresa ve solo lo suyo (1 min) · ventana C

1. En **C**, **Salir** y entra como `rrhh@comercial-pyme-demo.demo`.
2. Su bandeja y su dashboard solo tienen solicitudes de **Comercial Pyme Demo**. Nada de
   Industrias Demo.

> "Cada empresa vive aislada (RN-13): aunque compartan sistema, nadie ve datos de otra empresa."

3. Opcional: **Salir** y entra como `administracion@comercial-pyme-demo.demo`. En una pyme,
   Tesorería se llama **Administración** y Finanzas, **Gerencia** (RN-10).

### Escena 9 — La plataforma (30 s) · ventana D

1. En **D**, **Salir** y entra como `admin@alfa.demo`.
2. **Empresas cliente**: las dos empresas, con el formulario para registrar otra.

> "El equipo de ALFA da de alta a las empresas cliente, pero no ve sus solicitudes: esos datos son
> de cada empresa."

### Escena 10 — En el celular (30 s)

Muestra la aplicación en un celular, o en Chrome con **DevTools → modo dispositivo**:

- el login se adapta;
- el menú pasa a una **barra inferior**;
- las tablas se vuelven tarjetas;
- nada se sale de la pantalla.

> "Funciona desde 360 px de ancho: el empleado puede pedir su anticipo desde el teléfono."

### Cierre (30 s)

> "Vimos el anticipo de prestaciones de punta a punta con cuatro roles a la vez, y cada cambio
> llegó solo a quien le tocaba. Debajo hay más de mil pruebas automáticas, integración continua en
> GitHub y despliegue automático: cada cambio en `main` se publica solo. La segunda entrega, el 3
> de noviembre, suma las notificaciones de RRHH a todo el personal, la consulta de solicitudes con
> filtros y la gestión completa de empleados y empresas."

## 7. Escenas de la segunda entrega (Sprint 2, 3 de noviembre)

Para cuando el Sprint 2 esté en `main` (issue #75). Desde ese momento, la ventana **D** (Finanzas)
abre en **Consultar solicitudes**, que reemplaza al «Dashboard» de las escenas de arriba. Mismas
ventanas A a D.

1. **RRHH avisa a todos (ventana B → mirar A y C).** En **Notificaciones**, escribe «Pago de
   utilidades» y **Enviar a todo el personal**. En unos 5 s aparece en **Avisos** de A y de C, en
   la sección «Notificaciones de RRHH». En A, **Marcar como leída**: en B pasa a «Leída por 1 de …».
   > "RRHH ya no manda correos sueltos: avisa a toda la empresa desde ALFA y sabe quién lo leyó."
2. **RRHH corrige y elimina (ventana B → mirar A).** **Modificar**, cambia el mensaje y guarda: en A
   se ve la versión nueva con «(editada)». Luego **Eliminar** y confirma: desaparece en A.
3. **Finanzas consulta (ventana D).** En **Consultar solicitudes**, filtra por estado «Pago
   instruido» y por fechas: los totales y la lista cambian juntos.
   > "No hay reportes aparte: cada área consulta lo que necesita."
4. **RRHH solo consulta su empresa (ventana B).** En **Mi empresa**, los tipos de anticipo se ven,
   pero no hay botón para cambiarlos.
5. **La plataforma modifica la empresa (ventana D, como `admin@alfa.demo`).** En **Empresas
   cliente**, **Ver y modificar**: cambia el tope de la jornada extendida y guarda. Para dar de baja
   hay que escribir el nombre de la empresa (no lo confirmes en la demo).
6. **Baja de un empleado con aviso (ventana B).** En **Empleados**, **Desactivar** a alguien con una
   solicitud en revisión: la confirmación avisa cuántas tiene en curso. **Cancelar**.
7. **Los números que venden ALFA (ventana D, Finanzas).** En **Consultar solicitudes**, arriba de
   las tablas: **Tiempos de respuesta** (respuesta de RRHH, hasta el pago, atendidas en menos de
   48 h, pendientes con más de 48 h).
   > "Antes, más de dos semanas en papel. Esto lo mide la propia aplicación."
   > Luego **Exportar a Excel (CSV)**: se descarga la lista filtrada, lista para contabilidad.
8. **El comprobante del trabajador (ventana A).** Abre la solicitud pagada de la escena 5: el
   **Recorrido** muestra cada paso con su fecha y cuánto tardó. **Descargar constancia (PDF)**:
   ábrela y muéstrala.
   > "El trabajador se queda con su constancia y la empresa con el respaldo del descuento en la
   > liquidación, con el artículo 144 citado."
9. **Pagos pendientes de un solo golpe (ventana C, Tesorería).** En **Pagos por confirmar**,
   **Exportar a Excel (CSV)**: todos los pagos instruidos del día, con monto, canal y cédula.

Si al entrar y salir muchas veces aparece «Demasiados intentos», es el límite de 10 inicios de
sesión por correo cada 15 minutos (#62). Para la demo, en Render conviene subir
`LIMITE_LOGIN_MAX` a 50 (issue #75).

---

## 4. Lista de comprobación del tiempo real

Marca cada casilla durante el ensayo. Si todo está marcado, la demo está lista.

| #   | Acción (ventana)                      | Debe aparecer solo en…                                                | ✔   |
| --- | ------------------------------------- | --------------------------------------------------------------------- | --- |
| 1   | Empleado envía (A)                    | B: fila en Por revisar · B: aviso nuevo · D: En revisión +1           |     |
| 2   | RRHH aprueba (B)                      | A: Pago instruido + aviso · C: fila en Pago instruido + aviso · D: +1 |     |
| 3   | Tesorería paga (C)                    | A: Pagada + aviso + saldo actualizado · D: Pagada +1 + aviso          |     |
| 4   | RRHH rechaza (B)                      | A: Rechazada con motivo + aviso                                       |     |
| 5   | Empleado cancela (A)                  | B: la fila sale de Por revisar · B: aviso de cancelación              |     |
| 6   | RRHH registra o edita un empleado (B) | La lista y el saldo del empleado se actualizan                        |     |

> **Cómo funciona por dentro:** cada pantalla vuelve a pedir sus datos cada 5 segundos mientras
> está a la vista, y al instante cuando vuelves a ella. Con la pestaña oculta no consulta nada.
> Los avisos se crean en el servidor en el mismo momento del evento.

---

## 5. Si algo sale mal durante la demo

| Pasa esto                              | Haz esto                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La página tarda casi un minuto         | El servidor estaba dormido. Mientras carga, cuenta el problema (escena 0); luego responde normal                                                                         |
| Un cambio no aparece en otra ventana   | Espera 5 segundos con esa ventana **a la vista**. Si sigue sin aparecer, haz clic en ella: al recibir el foco se actualiza                                               |
| "No tienes saldo disponible"           | Ese empleado ya usó su tope. Cambia a otro empleado de la lista de RRHH                                                                                                  |
| Dos ventanas muestran el mismo usuario | Duplicaste una pestaña con sesión. **Salir** en esa ventana y entra con el usuario correcto                                                                              |
| Preguntan por los correos              | Los avisos funcionan dentro de la app. El servidor gratuito de Render bloquea el envío de correos; en local se ven con Mailpit (ver [MVP.md](MVP.md#7-avisos-y-correos)) |
| Algo falla de verdad                   | Sigue con la escena siguiente y, al final, muéstralo en local con `docker compose up`                                                                                    |

---

## 6. Preguntas probables y respuestas cortas

- **¿Cómo se calcula el saldo?** 15 días de salario por trimestre más 2 días por año desde el
  segundo, hasta 30 días adicionales (Art. 142). Tope: 75 % (Art. 144). Disponible = tope − pagado
  − comprometido.
- **¿Qué pasa si pido más de lo que tengo?** Se ajusta al disponible; no se rechaza (RN-04).
- **¿Quién ve mis documentos?** Tú y RRHH de tu empresa. Se guardan cifrados (AES-256) y cada
  descarga queda auditada.
- **¿ALFA paga?** No. Emite la instrucción de pago; la empresa paga por su contabilidad o su
  fideicomiso y Tesorería lo confirma (RN-09).
- **¿Cómo se actualiza solo?** Cada pantalla vuelve a pedir sus datos cada 5 segundos mientras está
  visible, y los avisos se generan en el servidor en el momento del evento.
- **¿Cómo se despliega?** Cada cambio que entra a `main` en GitHub pasa por la integración continua
  (lint, tipos, más de mil pruebas y Docker), y Render lo publica solo.
