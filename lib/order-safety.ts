import { neon } from "@neondatabase/serverless"
import { formatClientFullName } from "./client-fields"

export interface OrderChangeSnapshot {
  nombre_cliente?: string | null
  apellido_cliente?: string | null
  telefono_cliente?: string | null
  total?: number | null
  estado?: string | null
  productos?: number | null
}

export interface AuditEntry {
  accion: string
  resumen?: string | null
  fecha: string | Date
}

const ACTION_LABELS: Record<string, string> = {
  creado: "Creado",
  editado: "Editado",
  estado: "Cambio de estado",
  eliminado: "Eliminado",
  delete: "Eliminado",
  bulk_delete: "Eliminado",
  restaurado: "Restaurado",
  pesado: "Pesado",
}

let schemaReady: Promise<void> | null = null

export function resetOrderSafetySchemaForTests(): void {
  schemaReady = null
}

function databaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    ""
  )
}

async function applyOrderSafetySchema(): Promise<void> {
  const url = databaseUrl()
  if (!url) {
    throw new Error(
      "DATABASE_URL environment variable is required. Please ensure the Neon integration is properly connected in Project Settings.",
    )
  }

  const db = neon(url)
  await db`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ NULL`
  await db`
    CREATE TABLE IF NOT EXISTS auditoria_pedidos (
      id SERIAL PRIMARY KEY,
      id_pedido INTEGER NOT NULL,
      accion TEXT NOT NULL,
      datos_antes JSONB,
      datos_despues JSONB,
      resumen TEXT,
      fecha TIMESTAMPTZ DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')
    )
  `
  await db`
    CREATE INDEX IF NOT EXISTS pedidos_eliminado_en_idx
      ON pedidos (eliminado_en)
      WHERE eliminado_en IS NOT NULL
  `
  await db`
    CREATE INDEX IF NOT EXISTS auditoria_pedidos_id_pedido_idx
      ON auditoria_pedidos (id_pedido, id DESC)
  `
}

/** Corre el esquema aditivo una sola vez por proceso (cold start). Si falla, el próximo intento lo reintenta. */
export function ensureOrderSafetySchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = applyOrderSafetySchema().catch((error) => {
      schemaReady = null
      throw error
    })
  }
  return schemaReady
}

export function formatPesos(value: number): string {
  const rounded = Math.round(Number(value))
  const negative = rounded < 0
  const grouped = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return `${negative ? "-" : ""}$${grouped}`
}

function fullName(snapshot: OrderChangeSnapshot): string {
  return formatClientFullName(snapshot.nombre_cliente, snapshot.apellido_cliente)
}

export function describeOrderEdit(before: OrderChangeSnapshot, after: OrderChangeSnapshot): string {
  const parts: string[] = []
  const nameChanged = fullName(before) !== fullName(after)
  const phoneChanged = (before.telefono_cliente ?? "").trim() !== (after.telefono_cliente ?? "").trim()
  if (nameChanged || phoneChanged) parts.push("cambió cliente")
  if (after.productos != null) {
    parts.push(`${after.productos} producto${after.productos === 1 ? "" : "s"}`)
  }
  if (
    before.total != null &&
    after.total != null &&
    Number.isFinite(Number(before.total)) &&
    Number.isFinite(Number(after.total)) &&
    Math.round(Number(before.total)) !== Math.round(Number(after.total))
  ) {
    parts.push(`total ${formatPesos(Number(before.total))} → ${formatPesos(Number(after.total))}`)
  }
  if (before.estado && after.estado && before.estado !== after.estado) {
    parts.push(`estado ${before.estado} → ${after.estado}`)
  }
  return parts.join(", ") || "se guardó el pedido"
}

export function describeOrderCreated(total: number): string {
  return `Pedido nuevo, total ${formatPesos(total)}`
}

export function formatAuditWhen(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  return `${read("day")}/${read("month")} ${read("hour")}:${read("minute")}`
}

export function formatAuditLine(entry: AuditEntry): string {
  const label = ACTION_LABELS[entry.accion] ?? entry.accion
  const when = formatAuditWhen(entry.fecha)
  const prefix = when ? `${label} el ${when}` : label
  const resumen = entry.resumen?.trim()
  return resumen ? `${prefix} — ${resumen}` : prefix
}

export function isOverflowFlag(value: unknown): boolean {
  return value === true || value === "t" || value === "true"
}
