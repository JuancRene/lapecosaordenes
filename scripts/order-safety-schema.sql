-- Protección de pedidos: cambios 100% aditivos y retrocompatibles con main.
-- Las filas existentes quedan activas (eliminado_en NULL). main no necesita conocer
-- estas columnas: sus INSERT nombran columnas y sus SELECT siguen funcionando.
-- No borra, no trunca y no reescribe datos.

ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ NULL;

CREATE TABLE IF NOT EXISTS auditoria_pedidos (
  id SERIAL PRIMARY KEY,
  id_pedido INTEGER NOT NULL,
  accion TEXT NOT NULL,
  datos_antes JSONB,
  datos_despues JSONB,
  resumen TEXT,
  fecha TIMESTAMPTZ DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')
);

CREATE INDEX IF NOT EXISTS pedidos_eliminado_en_idx
  ON pedidos (eliminado_en)
  WHERE eliminado_en IS NOT NULL;

CREATE INDEX IF NOT EXISTS auditoria_pedidos_id_pedido_idx
  ON auditoria_pedidos (id_pedido, id DESC);
