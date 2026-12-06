-- Fechas del recorrido de una solicitud (épica Gestión de solicitudes, Sprint 2): cuándo se
-- envió, cuándo decidió RRHH y cuándo se pagó. Con ellas se miden los tiempos de respuesta
-- (indicadores de «Consultar solicitudes») y se arma la línea de tiempo del detalle.
ALTER TABLE solicitud_anticipo
  ADD COLUMN fecha_envio    TIMESTAMPTZ,
  ADD COLUMN fecha_decision TIMESTAMPTZ,
  ADD COLUMN fecha_pago     TIMESTAMPTZ;

-- Las solicitudes anteriores a esta migración toman las fechas de la auditoría de sus cambios
-- de estado (CAMBIO_ESTADO guarda en detalle el estado de destino «a»).
UPDATE solicitud_anticipo s SET
  fecha_envio = (
    SELECT min(a.fecha_hora) FROM registro_auditoria a
     WHERE a.entidad = 'solicitud_anticipo' AND a.entidad_id = s.id::text
       AND a.accion = 'CAMBIO_ESTADO' AND a.detalle->>'a' IN ('ENVIADA', 'EN_REVISION')),
  fecha_decision = (
    SELECT min(a.fecha_hora) FROM registro_auditoria a
     WHERE a.entidad = 'solicitud_anticipo' AND a.entidad_id = s.id::text
       AND a.accion = 'CAMBIO_ESTADO' AND a.detalle->>'a' IN ('PAGO_INSTRUIDO', 'RECHAZADA')),
  fecha_pago = (
    SELECT min(a.fecha_hora) FROM registro_auditoria a
     WHERE a.entidad = 'solicitud_anticipo' AND a.entidad_id = s.id::text
       AND a.accion = 'CAMBIO_ESTADO' AND a.detalle->>'a' = 'PAGADA');

-- Si no hubo auditoría (datos simulados cargados directo), se completa con lo que hay.
UPDATE solicitud_anticipo s SET
  fecha_envio = COALESCE(s.fecha_envio,
    CASE WHEN s.estado IN ('EN_REVISION', 'PAGO_INSTRUIDO', 'PAGADA', 'RECHAZADA') THEN s.fecha_creacion END),
  fecha_decision = COALESCE(s.fecha_decision,
    (SELECT i.fecha_emision FROM instruccion_pago i WHERE i.solicitud_id = s.id),
    CASE WHEN s.estado = 'RECHAZADA' THEN s.fecha_actualizacion END),
  fecha_pago = COALESCE(s.fecha_pago,
    CASE WHEN s.estado = 'PAGADA' THEN s.fecha_actualizacion END);

CREATE INDEX idx_solicitud_fecha_envio ON solicitud_anticipo (empresa_id, fecha_envio)
  WHERE fecha_envio IS NOT NULL;
