-- Épica Gestión de notificaciones (Brief v1.1): notificaciones que RRHH envía a todo el personal
-- de su empresa. Son distintas de los avisos de cada solicitud (tabla notificacion), que siguen
-- igual. Una notificación eliminada no se borra: se marca con fecha_eliminacion y deja de verse.
CREATE TABLE comunicado (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id        UUID NOT NULL REFERENCES empresa(id),
  autor_id          UUID NOT NULL REFERENCES usuario(id),
  titulo            VARCHAR(200) NOT NULL CHECK (length(trim(titulo)) > 0),
  mensaje           TEXT         NOT NULL CHECK (length(trim(mensaje)) > 0),
  fecha_creacion    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  fecha_edicion     TIMESTAMPTZ,
  fecha_eliminacion TIMESTAMPTZ
);
CREATE INDEX idx_comunicado_empresa_fecha
  ON comunicado (empresa_id, fecha_creacion DESC)
  WHERE fecha_eliminacion IS NULL;

-- Quién leyó cada notificación (para que RRHH sepa cuántos la leyeron).
CREATE TABLE comunicado_lectura (
  comunicado_id UUID        NOT NULL REFERENCES comunicado(id),
  usuario_id    UUID        NOT NULL REFERENCES usuario(id),
  fecha_lectura TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (comunicado_id, usuario_id)
);
