# Modelo de datos

**Estado: congelado al cierre del Sprint 0.** La fuente de verdad es
[`backend/db/migrations/001_modelo_inicial.sql`](../backend/db/migrations/001_modelo_inicial.sql).
Cualquier cambio posterior va en una migración nueva (ver [CONTRIBUTING.md](../CONTRIBUTING.md#3-las-10-reglas-para-no-tener-conflictos), regla 7).

| Migración                                                                         | Qué agrega                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`001_modelo_inicial.sql`](../backend/db/migrations/001_modelo_inicial.sql)       | Las 12 tablas del diagrama, los tipos enumerados, las reglas y los índices                                                                                                                                                              |
| [`002_soporte_contenido.sql`](../backend/db/migrations/002_soporte_contenido.sql) | `soporte_contenido` (clave, contenido cifrado, fecha): los bytes de los soportes cuando no hay S3 (`ALMACEN_SOPORTES=postgres`, producción en Render). No cambia ninguna tabla de la 001                                                |
| [`003_comunicados.sql`](../backend/db/migrations/003_comunicados.sql)             | `comunicado` y `comunicado_lectura`: las notificaciones que RRHH envía a todo el personal (épica Gestión de notificaciones, Brief v1.1) y quién las leyó. Eliminar una solo marca `fecha_eliminacion`. No cambia ninguna tabla anterior |

La prueba `backend/tests/unit/modelo-congelado.test.ts` verifica que los valores enumerados
(estados, roles, eventos, etc.) sean idénticos en la migración SQL, en `shared/src` y en el
contrato OpenAPI.

## Diagrama entidad-relación

```mermaid
erDiagram
    EMPRESA ||--o{ TIPO_ANTICIPO : configura
    EMPRESA ||--o{ REGLA_NOTIFICACION : define
    EMPRESA ||--o{ EMPLEADO : emplea
    EMPRESA ||--o{ USUARIO : tiene
    EMPLEADO ||--o| USUARIO : "cuenta (0..1)"
    EMPLEADO ||--o{ SALDO_DISPONIBLE : tiene
    TIPO_ANTICIPO ||--o{ SALDO_DISPONIBLE : "por tipo"
    EMPLEADO ||--o{ SOLICITUD_ANTICIPO : solicita
    TIPO_ANTICIPO ||--o{ SOLICITUD_ANTICIPO : "es de"
    SOLICITUD_ANTICIPO ||--|{ SOPORTE_DOCUMENTAL : adjunta
    SOLICITUD_ANTICIPO ||--o| INSTRUCCION_PAGO : genera
    SOLICITUD_ANTICIPO ||--o{ NOTIFICACION : origina
    USUARIO ||--o{ NOTIFICACION : recibe
    USUARIO ||--o{ CONSENTIMIENTO : acepta
    USUARIO ||--o{ REGISTRO_AUDITORIA : registra

    EMPRESA {
        uuid id PK
        varchar nombre
        varchar rif UK
        perfil_empresa perfil "GRANDE | PYME"
        varchar moneda "RNF-13"
        boolean activa
    }
    TIPO_ANTICIPO {
        uuid id PK
        uuid empresa_id FK
        codigo_tipo_anticipo codigo "PRESTACIONES | JORNADA_EXTENDIDA | VIATICOS"
        varchar nombre
        varchar base_legal
        numeric tope_porcentaje
        numeric tope_monto "RN-11"
        text[] causales_permitidas
        tipo_soporte[] soportes_requeridos
        boolean activo
    }
    REGLA_NOTIFICACION {
        uuid id PK
        uuid empresa_id FK
        evento_dominio evento
        destinatario_notificacion rol_destinatario
        canal_notificacion canal
    }
    EMPLEADO {
        uuid id PK
        uuid empresa_id FK
        varchar cedula "única por empresa"
        varchar nombre
        varchar area
        varchar cargo
        numeric salario_integral
        date fecha_ingreso
        boolean activo
    }
    USUARIO {
        uuid id PK
        uuid empresa_id FK "nulo solo para ADMIN_PLATAFORMA"
        uuid empleado_id FK "nulo si no es empleado"
        varchar email UK
        varchar hash_clave
        rol_usuario rol
        boolean activo
    }
    CONSENTIMIENTO {
        uuid id PK
        uuid usuario_id FK
        varchar version_politica
        timestamptz fecha_aceptacion
    }
    REGISTRO_AUDITORIA {
        bigint id PK
        uuid empresa_id FK
        uuid usuario_id FK
        varchar accion
        varchar entidad
        varchar entidad_id
        jsonb detalle
        timestamptz fecha_hora
    }
    SALDO_DISPONIBLE {
        uuid id PK
        uuid empresa_id FK
        uuid empleado_id FK
        uuid tipo_id FK
        numeric garantia_acumulada
        numeric tope
        numeric monto_anticipado
        numeric monto_comprometido
        numeric monto_disponible
        timestamptz fecha_calculo
    }
    SOLICITUD_ANTICIPO {
        uuid id PK
        uuid empresa_id FK
        uuid empleado_id FK
        uuid tipo_id FK
        varchar causal
        numeric monto_solicitado
        numeric monto_aprobable
        estado_solicitud estado
        text motivo_rechazo
        timestamptz fecha_creacion
        timestamptz fecha_actualizacion
    }
    SOPORTE_DOCUMENTAL {
        uuid id PK
        uuid solicitud_id FK
        tipo_soporte tipo "PLANILLA | PRESUPUESTO | FACTURA | RECIBO"
        varchar nombre_archivo
        varchar tipo_mime
        integer tamano_bytes
        varchar ruta_archivo
        char hash "SHA-256"
    }
    INSTRUCCION_PAGO {
        uuid id PK
        uuid solicitud_id FK "única"
        numeric monto
        canal_pago canal "CONTABILIDAD | FIDEICOMISO"
        timestamptz fecha_emision
        varchar referencia_pago
        date fecha_confirmacion
        text incidencia
    }
    NOTIFICACION {
        uuid id PK
        uuid empresa_id FK
        uuid usuario_id FK
        uuid solicitud_id FK
        evento_dominio evento
        canal_notificacion canal
        varchar titulo
        text mensaje
        estado_envio estado_envio "PENDIENTE | ENVIADO | FALLIDO"
        smallint intentos "0..3"
        boolean leida
    }
```

## Módulo dueño de cada entidad

| Entidad                                                   | Módulo | Responsable      |
| --------------------------------------------------------- | ------ | ---------------- |
| Empresa, TipoDeAnticipo, ReglaDeNotificacion              | CU-02  | Marcel Garavito  |
| Usuario, Consentimiento, RegistroDeAuditoria              | CU-02  | Marcel Garavito  |
| Empleado, SaldoDisponible                                 | CU-03  | Miguel Goncalves |
| SolicitudDeAnticipo, SoporteDocumental, InstruccionDePago | CU-01  | Mario Sánchez    |
| Notificacion                                              | CU-04  | José Berroterán  |

Un módulo **solo escribe en sus propias tablas**. Para leer o modificar datos de otro módulo,
usa su contrato (`backend/src/modules/<modulo>/contrato.ts`).

## Reglas que garantiza la propia base de datos

| Regla                                         | Cómo se garantiza                                                                                                                                                                             |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RNF-08 Exactitud al céntimo                   | Todos los montos son `NUMERIC(14,2)`; en la API viajan como string `"1500.00"`                                                                                                                |
| RN-04 El aprobable nunca supera lo solicitado | `CHECK (monto_aprobable <= monto_solicitado)`                                                                                                                                                 |
| RN-08 Todo rechazo requiere motivo            | `CHECK (estado <> 'RECHAZADA' OR motivo_rechazo no vacío)`                                                                                                                                    |
| RN-13 Aislamiento entre empresas              | `empresa_id` en toda tabla de negocio y llaves foráneas compuestas `(empleado_id, empresa_id)` y `(tipo_id, empresa_id)`: una solicitud no puede apuntar a un empleado o tipo de otra empresa |
| RN-14 Eliminación lógica                      | Columnas `activo` / `activa`; no hay `ON DELETE CASCADE`                                                                                                                                      |
| RNF-09 Auditoría inmutable                    | Disparadores que rechazan `UPDATE`, `DELETE` y `TRUNCATE` en `registro_auditoria`                                                                                                             |
| RF-SOL-03 Soportes                            | `CHECK` de tipo MIME (PDF, JPG, PNG) y tamaño máximo de 10 MB                                                                                                                                 |
| Cédula única                                  | `UNIQUE (empresa_id, cedula)`: única dentro de la empresa                                                                                                                                     |
| RIF y correo únicos                           | `UNIQUE (rif)`, `UNIQUE (email)`                                                                                                                                                              |
| RF-NOT-06 Reintentos                          | `intentos` entre 0 y 3                                                                                                                                                                        |

## Índices para alto volumen (sección 11.6)

- `solicitud_anticipo (empresa_id, estado, fecha_creacion DESC)` — bandejas y dashboard
- `solicitud_anticipo (empleado_id, fecha_creacion DESC)` — historial del empleado
- `notificacion (usuario_id, leida, fecha_creacion DESC)` — bandeja de avisos
- `notificacion (empresa_id, estado_envio, fecha_creacion DESC)` — seguimiento de envíos
- `empleado (empresa_id, area)` — reportes por área
- `registro_auditoria (empresa_id, fecha_hora DESC)` y `(entidad, entidad_id)` — consulta de auditoría

## Máquina de estados de la solicitud

Definida como datos en [`shared/src/estados.ts`](../shared/src/estados.ts) (`TRANSICIONES`).

```mermaid
stateDiagram-v2
    [*] --> BORRADOR: Crear (empleado)
    BORRADOR --> ENVIADA: Enviar (empleado)
    BORRADOR --> CANCELADA: Cancelar (empleado)
    ENVIADA --> EN_REVISION: Validación correcta (sistema) / aviso a RRHH
    ENVIADA --> RECHAZADA: Causal inválida o saldo cero (sistema) / aviso al empleado
    EN_REVISION --> APROBADA: Aprobar (RRHH)
    EN_REVISION --> RECHAZADA: Rechazar con motivo (RRHH) / aviso al empleado
    EN_REVISION --> CANCELADA: Cancelar (empleado) / aviso a RRHH
    APROBADA --> PAGO_INSTRUIDO: Emitir instrucción (sistema) / aviso a Tesorería, Finanzas y empleado
    PAGO_INSTRUIDO --> PAGADA: Confirmar pago (Tesorería) / aviso a empleado y Finanzas
    RECHAZADA --> [*]
    CANCELADA --> [*]
    PAGADA --> [*]
```

`ENVIADA` es un estado transitorio: el procesamiento automático (UC-01.2) siempre la lleva a
`EN_REVISION` o `RECHAZADA` en la misma operación.

Estados que **comprometen saldo** (RN-03): `EN_REVISION`, `APROBADA` y `PAGO_INSTRUIDO`.

```
monto disponible = tope − pagado (PAGADA) − comprometido (EN_REVISION + APROBADA + PAGO_INSTRUIDO)
```

## Destinatarios de avisos por defecto (RN-10)

Se cargan como `regla_notificacion` al registrar una empresa; cada empresa puede cambiarlos.
Los roles son los mismos en ambos perfiles; en una pyme, `TESORERIA` se muestra como
**Administración** y `FINANZAS` como **Gerencia**.

| Evento                  | Empresa grande      | Pyme                     | Empleado       |
| ----------------------- | ------------------- | ------------------------ | -------------- |
| `solicitud_en_revision` | RRHH                | RRHH                     | —              |
| `solicitud_aprobada`    | Tesorería, Finanzas | Administración, Gerencia | Sí             |
| `solicitud_rechazada`   | —                   | —                        | Sí, con motivo |
| `solicitud_cancelada`   | RRHH                | RRHH                     | —              |
| `pago_confirmado`       | Finanzas            | Gerencia                 | Sí             |
