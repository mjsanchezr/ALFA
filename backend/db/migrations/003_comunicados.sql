-- Épica Gestión de notificaciones (Brief v1.1): notificaciones que RRHH envía a todo el personal
-- de su empresa. Son distintas de los avisos de cada solicitud (tabla notificacion), que siguen
-- igual. Una notificación eliminada no se borra: se marca con fecha_eliminacion y deja de verse.
CREATE TABLE comunicado (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id        UUID NOT NULL REFERENCES empresa(id),
  -- autor_id: la persona de RRHH que la escribió; no recibe su propia notificación.
  autor_id          UUID NOT NULL REFERENCES usuario(id),
  titulo            VARCHAR(200) NOT NULL CHECK (length(trim(titulo)) > 0),
  mensaje           TEXT         NOT NULL CHECK (length(trim(mensaje)) > 0),
  fecha_creacion    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- fecha_edicion: se llena al corregir el título o el mensaje; NULL si nunca se modificó.
  -- fecha_eliminacion: borrado lógico; con valor, la notificación deja de verse en las bandejas.
  fecha_edicion     TIMESTAMPTZ,
  fecha_eliminacion TIMESTAMPTZ
);
-- Índice parcial: solo indexa las notificaciones vigentes (sin eliminar), que son las que se listan, de la más reciente a la más antigua.
CREATE INDEX idx_comunicado_empresa_fecha
  ON comunicado (empresa_id, fecha_creacion DESC)
  WHERE fecha_eliminacion IS NULL;

-- Quién leyó cada notificación (para que RRHH sepa cuántos la leyeron).
CREATE TABLE comunicado_lectura (
  comunicado_id UUID        NOT NULL REFERENCES comunicado(id),
  usuario_id    UUID        NOT NULL REFERENCES usuario(id),
  fecha_lectura TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- La llave primaria compuesta impide que una misma persona cuente dos veces como lectora; el
  -- INSERT ... ON CONFLICT DO NOTHING del servicio hace que marcar como leído sea repetible.
  PRIMARY KEY (comunicado_id, usuario_id)
);
