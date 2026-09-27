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

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos enumerados
-- ---------------------------------------------------------------------
CREATE TYPE perfil_empresa AS ENUM ('GRANDE', 'PYME');

CREATE TYPE rol_usuario AS ENUM (
  'EMPLEADO', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS', 'ADMIN_PLATAFORMA'
);

CREATE TYPE codigo_tipo_anticipo AS ENUM ('PRESTACIONES', 'JORNADA_EXTENDIDA', 'VIATICOS');

CREATE TYPE estado_solicitud AS ENUM (
  'BORRADOR', 'ENVIADA', 'EN_REVISION', 'APROBADA',
  'RECHAZADA', 'CANCELADA', 'PAGO_INSTRUIDO', 'PAGADA'
);

CREATE TYPE tipo_soporte AS ENUM ('PLANILLA', 'PRESUPUESTO', 'FACTURA', 'RECIBO');

CREATE TYPE canal_pago AS ENUM ('CONTABILIDAD', 'FIDEICOMISO');

CREATE TYPE evento_dominio AS ENUM (
  'solicitud_en_revision', 'solicitud_aprobada', 'solicitud_rechazada',
  'solicitud_cancelada', 'pago_confirmado'
);

CREATE TYPE destinatario_notificacion AS ENUM (
  'EMPLEADO_SOLICITANTE', 'ADMIN_RRHH', 'TESORERIA', 'FINANZAS'
);

CREATE TYPE canal_notificacion AS ENUM ('CORREO', 'APP');

CREATE TYPE estado_envio AS ENUM ('PENDIENTE', 'ENVIADO', 'FALLIDO');

-- ---------------------------------------------------------------------
-- CU-02 Empresas + seguridad
-- ---------------------------------------------------------------------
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
CREATE INDEX idx_empleado_empresa_area ON empleado (empresa_id, area);

-- Usuario se crea después de empleado porque puede estar vinculado a uno (0..1).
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
CREATE INDEX idx_usuario_empresa_rol ON usuario (empresa_id, rol);

CREATE TABLE consentimiento (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id        UUID NOT NULL REFERENCES usuario(id),
  version_politica  VARCHAR(20) NOT NULL,
  fecha_aceptacion  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (usuario_id, version_politica)
);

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
CREATE INDEX idx_solicitud_empresa_estado_fecha
  ON solicitud_anticipo (empresa_id, estado, fecha_creacion DESC);
CREATE INDEX idx_solicitud_empleado_fecha
  ON solicitud_anticipo (empleado_id, fecha_creacion DESC);
CREATE INDEX idx_solicitud_tipo ON solicitud_anticipo (tipo_id);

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
CREATE INDEX idx_soporte_solicitud ON soporte_documental (solicitud_id);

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
CREATE INDEX idx_notificacion_usuario_leida_fecha
  ON notificacion (usuario_id, leida, fecha_creacion DESC);
CREATE INDEX idx_notificacion_empresa_estado_fecha
  ON notificacion (empresa_id, estado_envio, fecha_creacion DESC);

-- ---------------------------------------------------------------------
-- Auditoría inmutable (RF-EMR-06, RNF-09)
-- ---------------------------------------------------------------------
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
CREATE INDEX idx_auditoria_empresa_fecha ON registro_auditoria (empresa_id, fecha_hora DESC);
CREATE INDEX idx_auditoria_entidad ON registro_auditoria (entidad, entidad_id);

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
