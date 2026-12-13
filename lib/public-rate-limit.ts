import { createHash } from "node:crypto"
import { getDatabase } from "./database"
import { rowsOf } from "./db-errors"

export function rateKey(kind: string, value: string): string {
  const digest = createHash("sha256").update(`${kind}:${value}`).digest("hex").slice(0, 40)
  return `${kind}:${digest}`
}

/** true si todavía entra en el cupo. La clave guarda un hash, no el teléfono. */
export async function allowPublicHit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const db = getDatabase()
  const rows = rowsOf<{ cantidad: number }>(await db`
    INSERT INTO limite_publico (clave, cantidad, vence_en)
    VALUES (${key}, 1, NOW() + (${windowSeconds} * INTERVAL '1 second'))
    ON CONFLICT (clave) DO UPDATE SET
      cantidad = CASE
        WHEN limite_publico.vence_en <= NOW() THEN 1
        ELSE limite_publico.cantidad + 1
      END,
      vence_en = CASE
        WHEN limite_publico.vence_en <= NOW() THEN NOW() + (${windowSeconds} * INTERVAL '1 second')
        ELSE limite_publico.vence_en
      END
    RETURNING cantidad
  `)
  const cantidad = Number(rows[0]?.cantidad ?? max + 1)
  if (cantidad === 1) {
    await db`DELETE FROM limite_publico WHERE vence_en < NOW() - INTERVAL '1 day'`
  }
  return cantidad <= max
}
