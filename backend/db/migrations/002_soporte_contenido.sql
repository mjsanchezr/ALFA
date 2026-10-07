-- Contenido cifrado de los soportes (CU-01, RNF-03) cuando no hay almacén S3.
-- Lo usa ALMACEN_SOPORTES=postgres: servidores cuyo disco se borra al reiniciar (Render gratis).
-- La fila de soporte_documental guarda la clave en ruta_archivo; aquí van los bytes ya cifrados
-- con AES-256-GCM: la base nunca ve el documento en claro.
CREATE TABLE soporte_contenido (
  clave          VARCHAR(300) PRIMARY KEY,
  contenido      BYTEA        NOT NULL,
  fecha_guardado TIMESTAMPTZ  NOT NULL DEFAULT now()
);
