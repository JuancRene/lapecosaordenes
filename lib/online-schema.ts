import { getDatabase } from "./database"
import { defaultOnlineHours, serviceYear } from "./online-hours"

let ready: Promise<void> | null = null

async function applyOnlineOrdersSchema(): Promise<void> {
  const db = getDatabase()
  const hours = JSON.stringify(defaultOnlineHours(serviceYear()))

  await db`ALTER TABLE productos ADD COLUMN IF NOT EXISTS disponible_online BOOLEAN NOT NULL DEFAULT false`
  await db`ALTER TABLE productos ADD COLUMN IF NOT EXISTS descripcion TEXT`
  await db`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'mostrador'`
  await db`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS token_seguimiento TEXT`
  await db`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS estado_pago TEXT NOT NULL DEFAULT 'a_cobrar'`
  await db`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS proveedor_pago TEXT`
  await db`
    CREATE UNIQUE INDEX IF NOT EXISTS pedidos_token_seguimiento_unique
    ON pedidos (token_seguimiento)
    WHERE token_seguimiento IS NOT NULL
  `
  await db`
    CREATE TABLE IF NOT EXISTS limite_publico (
      clave TEXT PRIMARY KEY,
      cantidad INTEGER NOT NULL,
      vence_en TIMESTAMPTZ NOT NULL
    )
  `
  await db`
    INSERT INTO configuracion (clave, valor, descripcion, fecha_actualizacion)
    SELECT 'pedidos_online', 'false', 'Activa o pausa los pedidos que hace el cliente desde la web', NOW()
    WHERE NOT EXISTS (SELECT 1 FROM configuracion WHERE clave = 'pedidos_online')
  `
  await db`
    INSERT INTO configuracion (clave, valor, descripcion, fecha_actualizacion)
    SELECT 'horarios_online', ${hours}, 'Días y turnos habilitados para pedir online', NOW()
    WHERE NOT EXISTS (SELECT 1 FROM configuracion WHERE clave = 'horarios_online')
  `
}

/** Cambios aditivos. Se puede correr muchas veces: no borra datos. */
export function ensureOnlineOrdersSchema(): Promise<void> {
  if (!ready) {
    ready = applyOnlineOrdersSchema().catch((error) => {
      ready = null
      throw error
    })
  }
  return ready
}
