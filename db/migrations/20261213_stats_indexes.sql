-- Índices para estadísticas e historial de pedidos.
--
-- Las consultas filtran por rango de fecha (fecha de retiro, o hora de
-- creación si el pedido no tiene retiro) y después agrupan. No traen todas
-- las filas a la aplicación. Cuando la tabla crece, un índice btree en esa
-- fecha evita leerla entera cada vez que se abre el reporte.
--
-- También hace falta un índice en detalle_pedido(id_pedido) para el ranking
-- de productos: Postgres no crea solo el índice de una clave foránea.
--
-- Este script no modifica ni borra pedidos. Se puede ejecutar más de una vez.
-- Si ya hay un índice parecido, no crea otro.
--
-- CREATE INDEX (sin CONCURRENTLY) toma un lock corto de escritura. En el
-- volumen de una rotisería dura un instante. Conviene correrlo con el local
-- cerrado, desde el SQL Editor de Neon.
--
-- No se indexan nombre ni teléfono: la búsqueda es por texto parcial
-- (ILIKE '%...%') y un btree no la acelera. El rango de fechas ya recorta
-- las filas antes de comparar el nombre.

DO $$
DECLARE
  tipo text;
BEGIN
  SELECT data_type INTO tipo
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'pedidos'
    AND column_name = 'fecha_retiro';

  IF tipo IN ('timestamp with time zone', 'timestamp without time zone') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'pedidos'
        AND indexdef ILIKE '%(fecha_retiro%'
    ) THEN
      EXECUTE 'CREATE INDEX idx_pedidos_fecha_retiro ON pedidos (fecha_retiro)';
    END IF;
  END IF;

  SELECT data_type INTO tipo
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'pedidos'
    AND column_name = 'hora_creacion';

  IF tipo IN ('timestamp with time zone', 'timestamp without time zone') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'pedidos'
        AND indexdef ILIKE '%(hora_creacion%'
    ) THEN
      EXECUTE 'CREATE INDEX idx_pedidos_hora_creacion ON pedidos (hora_creacion)';
    END IF;
  END IF;

  IF to_regclass('public.detalle_pedido') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'detalle_pedido'
        AND indexdef ILIKE '%(id_pedido%'
    ) THEN
      EXECUTE 'CREATE INDEX idx_detalle_pedido_id_pedido ON detalle_pedido (id_pedido)';
    END IF;
  END IF;
END $$;
