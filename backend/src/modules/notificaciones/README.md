# CU-04 Gestión de notificaciones + reportes[cite: 10]

**Responsable:** José Berroterán · **Revisión cruzada:** CU-02 Empresas[cite: 10]

Bandeja de avisos, cola y worker de correos, recordatorios, dashboard y reportes. Dueño de `notificacion`[cite: 10].

- **Consume:** CU-02 (`listarReglas`, `listarUsuariosPorRol`), eventos de CU-01 (bus), CU-01 (`obtenerSolicitud`)[cite: 10].
- **Ofrece:** `registrarSuscriptores(bus)`; no expone métodos a CU-01[cite: 10].
- Flujo de un evento (UC-04.1): recibir evento → resolver destinatarios con las reglas de la empresa → crear el aviso en la bandeja → encolar el correo en la cola `correos` (`pg-boss`)[cite: 10, 12]. El worker (`backend/src/worker.ts`) lo envía con hasta 3 reintentos[cite: 10].
- El envío nunca debe bloquear ni hacer fallar la operación que originó el evento (RNF-10)[cite: 10].

---

## 📋 Alcance y Estado por Sprint

| Sprint | Alcance                                                             | Estado                                     |
| ------ | ------------------------------------------------------------------- | ------------------------------------------ |
| **2**  | **Bandeja de avisos (RF-NOT-01 a RF-NOT-05)**                       | **✅ Completado (Tarea #25)**[cite: 10]    |
| 3      | Correos asíncronos con reintentos, dashboard (RF-NOT-06, RF-REP-01) | ⏳ En progreso (Tarea #26 y #27)[cite: 10] |
| 5      | Reglas por empresa, reportes exportables (RF-NOT-07, RF-REP-02)     | ⚪ Pendiente[cite: 10]                     |
| 6      | Recordatorios (RF-NOT-08)                                           | ⚪ Pendiente[cite: 10]                     |

---

## 🏗️ Estructura de Archivos del Módulo (`backend/src/modules/notificaciones/`)

- **`contrato.ts`**: Define los tipos de datos, interfaces y contratos principales del módulo[cite: 6].
- **`servicio.ts`**: Contiene la implementación de la lógica de negocio en PostgreSQL y la publicación en la cola de `pg-boss`[cite: 12].
- **`rutas.ts`**: Expone las rutas de Express (con sus controladores en línea) de la bandeja y los reportes[cite: 11].
- **`mock.ts`**: Proporciona una implementación en memoria de `ServicioNotificaciones` para pruebas desacopladas[cite: 9].
- **`index.ts`**: Punto de entrada barrel que exporta todas las entidades del módulo[cite: 8].

---

## ⚙️ Explicación de Funcionamiento por Componente

### 1. Contratos y Tipos (`contrato.ts`)

- Define la constante `COLA_CORREOS = 'correos'` para especificar la cola de `pg-boss`[cite: 6].
- Especifica la interfaz `TrabajoCorreo` con la estructura que se entrega al worker (`notificacionId`, `para`, `asunto`, `cuerpo`, `evento`)[cite: 6].
- Modela la interfaz `Notificacion` con los atributos de persistencia (`id`, `empresaId`, `usuarioId`, `solicitudId`, `titulo`, `mensaje`, `leida`, `creadoEn`)[cite: 6].
- Establece la interfaz `ServicioNotificaciones` con las operaciones obligatorias `registrarSuscriptores`, `listarPorUsuario` y `marcarComoLeida`[cite: 6].

### 2. Servicio de Notificaciones (`servicio.ts`)

- La clase `ServicioNotificacionesPg` gestiona la lógica central con la base de datos PostgreSQL y `pg-boss`. Recibe dependencias tipadas (`{ empresas }`), sin duck typing[cite: 12].
- **Registro de Suscriptores:** Mediante `registrarSuscriptores(bus)`, el servicio se suscribe a los eventos de dominio `solicitud_en_revision`, `solicitud_aprobada`, `solicitud_rechazada`, `solicitud_cancelada` y `pago_confirmado`[cite: 12].
- **Procesamiento de Eventos:** El método `procesarEventoSolicitud` extrae el `empresaId`, `solicitudId` y `empleadoId` del payload[cite: 12].
- **Resolución de Destinatarios:** Consulta las reglas de la empresa vía `deps.empresas.listarReglas`[cite: 12]. Si no existen reglas específicas, aplica destinatarios por defecto según el perfil de la empresa (`GRANDE` o `PYME`) mediante `DESTINATARIOS_POR_DEFECTO`[cite: 12].
- **Obtención de Usuarios:** Resuelve los destinatarios (`EMPLEADO_SOLICITANTE` o por rol) convirtiéndolos a identificadores de usuario y correos con las funciones delegadas de `deps.empresas`[cite: 12].
- **Persistencia y Publicación:** Inserta un registro en la tabla `notificacion` por cada destinatario y canal (evento, canal, título, mensaje y `estado_envio`) y encola en `COLA_CORREOS` los avisos de canal `CORREO` con `boss.send`[cite: 6, 12].
- **Bandeja Paginada:** `listarPorUsuario` ejecuta consultas SQL con `LIMIT` y `OFFSET` filtrando por `empresa_id` y `usuario_id`, retornando los ítems, el conteo total y `totalNoLeidas`[cite: 12].
- **Marcar Lectura:** `marcarComoLeida` actualiza la columna `leida = true` para la notificación perteneciente al usuario[cite: 12].

### 3. Definición de Rutas (`rutas.ts`)

- `crearRutasNotificaciones(servicio)`: Configura el enrutador con `GET /` y `PATCH /:id/leida`. Los controladores van en línea (como en CU-01): leen `req.usuario` (`empresaDelUsuario`, `req.usuario.id`), pagina con `leerPaginacion`/`paginar` y responde `{ datos, pagina, tamanoPagina, total, noLeidas }`[cite: 11].
- `crearRutasReportes`: Expone `/dashboard` y `/anticipos` (RF-REP-01/02); hoy responden `501` hasta la tarea de reportes[cite: 11].

### 4. Mock para Pruebas (`mock.ts`)

- La clase `ServicioNotificacionesMock` permite ejecutar pruebas unitarias y de integración sin depender de PostgreSQL ni de `pg-boss`[cite: 9].
- Almacena las notificaciones y eventos recibidos en arreglos en memoria y simula la paginación y cambio de estado a leído[cite: 9].

### 5. Exportación del Módulo (`index.ts`)

- Reexporta los contratos, el servicio, las rutas y el mock para ser consumidos de manera limpia por el resto de la aplicación[cite: 8].
