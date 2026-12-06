-- =====================================================================
-- ALFA — Modelo de datos inicial (congelado en el Sprint 0)
-- Fuente: Documento de Arquitectura v3.0, sección 6 / Figura 3 (ER).
--
-- Reglas del modelo:
--   * Montos en NUMERIC(14,2): exactos al céntimo (RNF-08).
--   * Eliminación lógica con columnas activo/activa (RN-14).
--   * Toda tabla de negocio lleva empresa_id para el aislamiento por
--     empresa (RN-13) y para los índices por empresa, estado y fecha.
--   * registro_auditoria no admite UPDATE, DELETE ni TRUNCATE (RNF-09).
--
-- NO edites esta migración después de fusionada en develop.
-- Cualquier cambio va en una migración nueva (002_..., 003_...).
-- =====================================================================

-- pgcrypto aporta gen_random_uuid(), que genera los UUID usados como clave primaria.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos enumerados
-- ---------------------------------------------------------------------
-- Los tipos ENUM limitan cada columna a un conjunto fijo de valores; son los mismos que
-- las constantes de shared/src (dominio.ts, estados.ts, eventos.ts).
-- GRANDE: más de 30 personas. PYME: el resto (RN-10).
CREATE TYPE perfil_empresa AS ENUM ('GRANDE', 'PYME');

-- Roles del sistema. En una pyme, TESORERIA lo cumple Administración y FINANZAS lo cumple Gerencia.
CREATE TYPE rol_usuario AS ENUM (
  'EMPLEADO', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS', 'ADMIN_PLATAFORMA'
);

-- Tipos de anticipo que ALFA contempla; solo PRESTACIONES (Art. 144 LOTTT) viene precargado.
CREATE TYPE codigo_tipo_anticipo AS ENUM ('PRESTACIONES', 'JORNADA_EXTENDIDA', 'VIATICOS');

-- Estados de la solicitud: BORRADOR, ENVIADA, EN_REVISION, APROBADA/RECHAZADA, PAGO_INSTRUIDO, PAGADA y CANCELADA.
CREATE TYPE estado_solicitud AS ENUM (
  'BORRADOR', 'ENVIADA', 'EN_REVISION', 'APROBADA',
  'RECHAZADA', 'CANCELADA', 'PAGO_INSTRUIDO', 'PAGADA'
);

-- Documentos que respaldan una solicitud (la planilla la genera ALFA; el presupuesto lo sube el empleado).
CREATE TYPE tipo_soporte AS ENUM ('PLANILLA', 'PRESUPUESTO', 'FACTURA', 'RECIBO');

-- Por dónde ejecuta la empresa el pago (RN-09).
CREATE TYPE canal_pago AS ENUM ('CONTABILIDAD', 'FIDEICOMISO');

-- Eventos que CU-01 publica y CU-04 convierte en avisos.
CREATE TYPE evento_dominio AS ENUM (
  'solicitud_en_revision', 'solicitud_aprobada', 'solicitud_rechazada',
  'solicitud_cancelada', 'pago_confirmado'
);

-- A quién se avisa: el dueño de la solicitud o un rol de la empresa (no incluye ADMIN_PLATAFORMA ni EMPLEADO genérico).
CREATE TYPE destinatario_notificacion AS ENUM (
  'EMPLEADO_SOLICITANTE', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS'
);

-- CORREO: lo envía el worker con reintentos. APP: aviso interno en la bandeja.
CREATE TYPE canal_notificacion AS ENUM ('CORREO', 'APP');

-- Entrega de un aviso: PENDIENTE hasta enviarse, ENVIADO si salió, FALLIDO al agotar los reintentos.
CREATE TYPE estado_envio AS ENUM ('PENDIENTE', 'ENVIADO', 'FALLIDO');

-- ---------------------------------------------------------------------
-- CU-02 Empresas + seguridad
-- ---------------------------------------------------------------------
-- Empresa cliente de ALFA. Es el inquilino: casi toda tabla de negocio cuelga de ella por empresa_id.
CREATE TABLE empresa (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre              VARCHAR(200) NOT NULL,
  rif                 VARCHAR(20)  NOT NULL UNIQUE,
  perfil              perfil_empresa NOT NULL,
  moneda              VARCHAR(3)   NOT NULL DEFAULT 'VES',
  activa              BOOLEAN      NOT NULL DEFAULT TRUE,
  fecha_creacion      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Tipos de anticipo habilitados por empresa, con su tope y los documentos que exigen.
-- tope_porcentaje: porcentaje de la garantía acumulada que se puede anticipar (75 para prestaciones).
-- tope_monto: alternativa en monto fijo. causales_permitidas: causales válidas del tipo.
-- soportes_requeridos: documentos obligatorios antes de enviar la solicitud.
CREATE TABLE tipo_anticipo (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id           UUID NOT NULL REFERENCES empresa(id),
  codigo               codigo_tipo_anticipo NOT NULL,
  nombre               VARCHAR(100) NOT NULL,
  base_legal           VARCHAR(200),
  tope_porcentaje      NUMERIC(5,2)  CHECK (tope_porcentaje IS NULL OR (tope_porcentaje > 0 AND tope_porcentaje <= 100)),
  tope_monto           NUMERIC(14,2) CHECK (tope_monto IS NULL OR tope_monto > 0),
  causales_permitidas  TEXT[]         NOT NULL DEFAULT '{}',
  soportes_requeridos  tipo_soporte[] NOT NULL DEFAULT '{}',
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (empresa_id, codigo),
  UNIQUE (id, empresa_id)  -- permite FK compuestas que garantizan la misma empresa
);

-- Quién recibe cada evento y por qué canal en cada empresa (RF-NOT-07). Se carga con los
-- destinatarios por defecto del perfil al registrar la empresa. El UNIQUE evita reglas repetidas.
CREATE TABLE regla_notificacion (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id        UUID NOT NULL REFERENCES empresa(id),
  evento            evento_dominio NOT NULL,
  rol_destinatario  destinatario_notificacion NOT NULL,
  canal             canal_notificacion NOT NULL,
  UNIQUE (empresa_id, evento, rol_destinatario, canal)
);

-- ---------------------------------------------------------------------
-- CU-03 Empleados
-- ---------------------------------------------------------------------
-- Persona que trabaja en una empresa. salario_integral es la base del cálculo de su garantía de prestaciones.
-- UNIQUE (empresa_id, cedula): la misma cédula no se repite dentro de una empresa.
CREATE TABLE empleado (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          UUID NOT NULL REFERENCES empresa(id),
  cedula              VARCHAR(15)   NOT NULL,
  nombre              VARCHAR(200)  NOT NULL,
  area                VARCHAR(100)  NOT NULL,
  cargo               VARCHAR(100)  NOT NULL,
  salario_integral    NUMERIC(14,2) NOT NULL CHECK (salario_integral > 0),
  fecha_ingreso       DATE          NOT NULL,
  activo              BOOLEAN       NOT NULL DEFAULT TRUE,
  fecha_creacion      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ   NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, cedula),
  UNIQUE (id, empresa_id)  -- permite FK compuestas que garantizan la misma empresa
);
-- Acelera los listados y reportes de empleados filtrados por empresa y área.
CREATE INDEX idx_empleado_empresa_area ON empleado (empresa_id, area);

-- Usuario se crea después de empleado porque puede estar vinculado a uno (0..1).
-- Cuenta de acceso. empleado_id es UNIQUE: un empleado tiene como máximo una cuenta.
-- Los CHECK de abajo garantizan que ADMIN_PLATAFORMA no tenga empresa, que los demás roles sí
-- la tengan y que todo usuario EMPLEADO esté vinculado a un empleado. hash_clave guarda el hash bcrypt, nunca la clave.
CREATE TABLE usuario (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      UUID REFERENCES empresa(id),           -- NULL solo para ADMIN_PLATAFORMA
  empleado_id     UUID UNIQUE REFERENCES empleado(id),   -- NULL si no es empleado
  email           VARCHAR(254) NOT NULL UNIQUE,
  hash_clave      VARCHAR(255) NOT NULL,
  rol             rol_usuario  NOT NULL,
  activo          BOOLEAN      NOT NULL DEFAULT TRUE,
  fecha_creacion  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT usuario_empresa_segun_rol CHECK (
    (rol = 'ADMIN_PLATAFORMA' AND empresa_id IS NULL) OR
    (rol <> 'ADMIN_PLATAFORMA' AND empresa_id IS NOT NULL)
  ),
  CONSTRAINT usuario_empleado_segun_rol CHECK (rol <> 'EMPLEADO' OR empleado_id IS NOT NULL)
);
-- Búsqueda de las personas de una empresa por rol (por ejemplo, a quién avisar en cada evento).
CREATE INDEX idx_usuario_empresa_rol ON usuario (empresa_id, rol);

-- Aceptación de la política de protección de datos por usuario y versión (RF-EMR-05).
-- UNIQUE (usuario_id, version_politica): se acepta una sola vez cada versión.
CREATE TABLE consentimiento (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id        UUID NOT NULL REFERENCES usuario(id),
  version_politica  VARCHAR(20) NOT NULL,
  fecha_aceptacion  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, version_politica)
);

-- Saldo calculado de cada empleado por tipo de anticipo: garantía acumulada, tope (75 %), lo ya
-- anticipado, lo comprometido en solicitudes en curso y lo disponible (RN-03). Una fila por empleado y tipo.
-- Las claves foráneas compuestas con empresa_id aseguran que empleado y tipo sean de la misma empresa (RN-13).
CREATE TABLE saldo_disponible (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          UUID NOT NULL REFERENCES empresa(id),
  empleado_id         UUID NOT NULL,
  tipo_id             UUID NOT NULL,
  garantia_acumulada  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (garantia_acumulada >= 0),
  tope                NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tope >= 0),
  monto_anticipado    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monto_anticipado >= 0),
  monto_comprometido  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monto_comprometido >= 0),
  monto_disponible    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monto_disponible >= 0),
  fecha_calculo       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, tipo_id),
  FOREIGN KEY (empleado_id, empresa_id) REFERENCES empleado(id, empresa_id),
  FOREIGN KEY (tipo_id, empresa_id) REFERENCES tipo_anticipo(id, empresa_id)
);

-- ---------------------------------------------------------------------
-- CU-01 Solicitudes
-- ---------------------------------------------------------------------
-- Solicitud de anticipo de un empleado y su estado en el flujo. monto_aprobable es lo que el
-- sistema permite pagar (RN-04); se llena al validar la solicitud.
CREATE TABLE solicitud_anticipo (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          UUID NOT NULL REFERENCES empresa(id),
  empleado_id         UUID NOT NULL,
  tipo_id             UUID NOT NULL,
  causal              VARCHAR(50)   NOT NULL,
  monto_solicitado    NUMERIC(14,2) NOT NULL CHECK (monto_solicitado > 0),
  monto_aprobable     NUMERIC(14,2) CHECK (monto_aprobable IS NULL OR monto_aprobable >= 0),
  estado              estado_solicitud NOT NULL DEFAULT 'BORRADOR',
  motivo_rechazo      TEXT,
  fecha_creacion      TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- RN-13: empleado y tipo deben pertenecer a la misma empresa de la solicitud.
  FOREIGN KEY (empleado_id, empresa_id) REFERENCES empleado(id, empresa_id),
  FOREIGN KEY (tipo_id, empresa_id) REFERENCES tipo_anticipo(id, empresa_id),
  -- RN-04: nunca se aprueba por encima de lo solicitado ni de lo aprobable.
  CONSTRAINT solicitud_aprobable_no_supera_solicitado
    CHECK (monto_aprobable IS NULL OR monto_aprobable <= monto_solicitado),
  -- RN-08: todo rechazo requiere un motivo.
  CONSTRAINT solicitud_rechazo_con_motivo
    CHECK (estado <> 'RECHAZADA' OR (motivo_rechazo IS NOT NULL AND length(trim(motivo_rechazo)) > 0))
);
-- Bandejas de RRHH y Tesorería: solicitudes de una empresa por estado, de la más reciente a la más antigua.
CREATE INDEX idx_solicitud_empresa_estado_fecha
  ON solicitud_anticipo (empresa_id, estado, fecha_creacion DESC);
-- Historial de solicitudes de un empleado, de la más reciente a la más antigua.
CREATE INDEX idx_solicitud_empleado_fecha
  ON solicitud_anticipo (empleado_id, fecha_creacion DESC);
-- Apoya la clave foránea hacia tipo_anticipo y las consultas por tipo (dashboard).
CREATE INDEX idx_solicitud_tipo ON solicitud_anticipo (tipo_id);

-- Metadatos de cada archivo adjunto; el archivo en sí está en el almacén. Los CHECK limitan el
-- formato (PDF, JPG o PNG) y el tamaño (10 MB como máximo, RF-SOL-03).
CREATE TABLE soporte_documental (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id    UUID NOT NULL REFERENCES solicitud_anticipo(id),
  tipo            tipo_soporte NOT NULL,
  nombre_archivo  VARCHAR(255) NOT NULL,
  tipo_mime       VARCHAR(50)  NOT NULL CHECK (tipo_mime IN ('application/pdf', 'image/jpeg', 'image/png')),
  tamano_bytes    INTEGER      NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 10485760),
  ruta_archivo    VARCHAR(500) NOT NULL,  -- clave del objeto en el almacén (cifrado en reposo)
  hash            CHAR(64)     NOT NULL,  -- SHA-256 del contenido
  fecha_carga     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Carga rápida de los soportes de una solicitud.
CREATE INDEX idx_soporte_solicitud ON soporte_documental (solicitud_id);

-- Orden de pago que se genera al aprobar una solicitud; Tesorería la confirma con la referencia
-- del pago. El CHECK exige que referencia y fecha de confirmación se llenen juntas o ninguna.
CREATE TABLE instruccion_pago (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id        UUID NOT NULL UNIQUE REFERENCES solicitud_anticipo(id),  -- 0..1 por solicitud
  monto               NUMERIC(14,2) NOT NULL CHECK (monto > 0),
  canal               canal_pago    NOT NULL,
  fecha_emision       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  referencia_pago     VARCHAR(100),
  fecha_confirmacion  DATE,
  incidencia          TEXT,  -- UC-01.4 flujo 2a: el pago no pudo ejecutarse
  CONSTRAINT instruccion_confirmacion_completa
    CHECK ((referencia_pago IS NULL) = (fecha_confirmacion IS NULL))
);

-- ---------------------------------------------------------------------
-- CU-04 Notificaciones
-- ---------------------------------------------------------------------
-- Aviso para un usuario, ya sea de bandeja (APP) o correo (CORREO). Para correos, estado_envio e
-- intentos reflejan el trabajo del worker: intentos cuenta los reintentos usados (0 a 3, RF-NOT-06).
-- leida solo tiene sentido para los avisos de bandeja.
CREATE TABLE notificacion (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      UUID NOT NULL REFERENCES empresa(id),
  usuario_id      UUID NOT NULL REFERENCES usuario(id),
  solicitud_id    UUID REFERENCES solicitud_anticipo(id),
  evento          evento_dominio     NOT NULL,
  canal           canal_notificacion NOT NULL,
  titulo          VARCHAR(200) NOT NULL,
  mensaje         TEXT         NOT NULL,
  estado_envio    estado_envio NOT NULL DEFAULT 'PENDIENTE',
  intentos        SMALLINT     NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 3),
  leida           BOOLEAN      NOT NULL DEFAULT FALSE,
  fecha_creacion  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  fecha_envio     TIMESTAMPTZ
);
-- Bandeja del usuario: sus avisos sin leer primero y por fecha.
CREATE INDEX idx_notificacion_usuario_leida_fecha
  ON notificacion (usuario_id, leida, fecha_creacion DESC);
-- Seguimiento por empresa de los avisos pendientes o fallidos.
CREATE INDEX idx_notificacion_empresa_estado_fecha
  ON notificacion (empresa_id, estado_envio, fecha_creacion DESC);

-- ---------------------------------------------------------------------
-- Auditoría inmutable (RF-EMR-06, RNF-09)
-- ---------------------------------------------------------------------
-- Bitácora de acciones (login, cambios de estado, descargas). Solo admite INSERT: los triggers
-- de abajo bloquean UPDATE, DELETE y TRUNCATE, de modo que nadie puede alterar el historial (RNF-09).
CREATE TABLE registro_auditoria (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  UUID REFERENCES empresa(id),
  usuario_id  UUID REFERENCES usuario(id),
  accion      VARCHAR(50)  NOT NULL,   -- ej. LOGIN, CAMBIO_ESTADO, CAMBIO_CONFIG, DESCARGA_SOPORTE
  entidad     VARCHAR(50)  NOT NULL,
  entidad_id  VARCHAR(64),
  detalle     JSONB,
  fecha_hora  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Consulta de la bitácora de una empresa en orden cronológico inverso.
CREATE INDEX idx_auditoria_empresa_fecha ON registro_auditoria (empresa_id, fecha_hora DESC);
-- Historial de una entidad concreta (por ejemplo, todo lo ocurrido con una solicitud).
CREATE INDEX idx_auditoria_entidad ON registro_auditoria (entidad, entidad_id);

-- Función del trigger: lanza siempre un error, lo que cancela la operación que lo activó.
CREATE FUNCTION auditoria_inmutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'registro_auditoria es inmutable: % no permitido', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_auditoria_sin_update_delete
  BEFORE UPDATE OR DELETE ON registro_auditoria
  FOR EACH ROW EXECUTE FUNCTION auditoria_inmutable();

CREATE TRIGGER trg_auditoria_sin_truncate
  BEFORE TRUNCATE ON registro_auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION auditoria_inmutable();

-- ---------------------------------------------------------------------
-- fecha_actualizacion automática
-- ---------------------------------------------------------------------
-- Función del trigger que refresca fecha_actualizacion en cada UPDATE sin que la aplicación deba hacerlo.
CREATE FUNCTION tocar_fecha_actualizacion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.fecha_actualizacion := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_empresa_actualizacion BEFORE UPDATE ON empresa
  FOR EACH ROW EXECUTE FUNCTION tocar_fecha_actualizacion();
CREATE TRIGGER trg_empleado_actualizacion BEFORE UPDATE ON empleado
  FOR EACH ROW EXECUTE FUNCTION tocar_fecha_actualizacion();
CREATE TRIGGER trg_solicitud_actualizacion BEFORE UPDATE ON solicitud_anticipo
  FOR EACH ROW EXECUTE FUNCTION tocar_fecha_actualizacion();
