-- Pedidos online de La Pecosa.
-- Es aditiva: no borra columnas ni datos, y se puede correr más de una vez.
-- La app también la aplica sola la primera vez que alguien abre el menú público
-- o la configuración (lib/online-schema.ts). Si preferís, corré este archivo en Neon.

ALTER TABLE productos ADD COLUMN IF NOT EXISTS disponible_online BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE productos ADD COLUMN IF NOT EXISTS descripcion TEXT;

ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'mostrador';
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS token_seguimiento TEXT;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS estado_pago TEXT NOT NULL DEFAULT 'a_cobrar';
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS proveedor_pago TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS pedidos_token_seguimiento_unique
  ON pedidos (token_seguimiento)
  WHERE token_seguimiento IS NOT NULL;

CREATE TABLE IF NOT EXISTS limite_publico (
  clave TEXT PRIMARY KEY,
  cantidad INTEGER NOT NULL,
  vence_en TIMESTAMPTZ NOT NULL
);

INSERT INTO configuracion (clave, valor, descripcion, fecha_actualizacion)
SELECT 'pedidos_online', 'false', 'Activa o pausa los pedidos que hace el cliente desde la web', NOW()
WHERE NOT EXISTS (SELECT 1 FROM configuracion WHERE clave = 'pedidos_online');

INSERT INTO configuracion (clave, valor, descripcion, fecha_actualizacion)
SELECT 'horarios_online', '[]', 'Días y turnos habilitados para pedir online', NOW()
WHERE NOT EXISTS (SELECT 1 FROM configuracion WHERE clave = 'horarios_online');

-- Después de aplicarla:
-- 1. En Configuración, activá "Aceptar pedidos online" y revisá turnos y costo de envío.
-- 2. Marcá "Web" en los productos que querés mostrar. Empiezan apagados a propósito.
-- 3. El menú público queda en /pedir.
