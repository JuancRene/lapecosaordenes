/** Pedidos que la cocina sigue viendo. Completado y cancelado salen de la pantalla. */
const CLOSED_KITCHEN_STATUSES = new Set(["completado", "cancelado"])

/** Consulta corta mientras la pantalla está en vivo. Unos segundos, no inmediato. */
export const KITCHEN_POLL_MS = 4000

/** Tope cuando la red falla, para no martillar Neon en un turno entero. */
export const KITCHEN_POLL_MAX_MS = 30_000

/** Mientras no hay red, un intento espaciado por si el evento `online` no llega. */
export const KITCHEN_OFFLINE_POLL_MS = 8000

/** A partir de acá el pedido se marca demorado. */
export const KITCHEN_ATTENTION_MS = 15 * 60 * 1000

/** A partir de acá el pedido se marca tarde. */
export const KITCHEN_LATE_MS = 30 * 60 * 1000

/** Cuánto queda resaltado un pedido que acaba de entrar. */
export const KITCHEN_HIGHLIGHT_MS = 60_000

export function isOpenKitchenOrder(estado: string | null | undefined): boolean {
  const normalized = (estado || "").trim().toLowerCase()
  return !CLOSED_KITCHEN_STATUSES.has(normalized)
}

/**
 * El navegador no deja que la página setee `If-None-Match` (es un header reservado).
 * La revisión viaja en `?rev=` y, si algún cliente sí manda el header, también lo aceptamos.
 * Solo un md5 de 32 hex: no se interpola en SQL.
 */
export function normalizePresentedRevision(value: string | null | undefined): string | null {
  if (!value) return null
  const first = value.split(",")[0]?.trim() ?? ""
  const token = first.replace(/^W\//i, "").replace(/^"/, "").replace(/"$/, "").trim()
  if (!/^[a-f0-9]{32}$/i.test(token)) return null
  return token.toLowerCase()
}

export function revisionMatches(presented: string | null | undefined, revision: string): boolean {
  const token = normalizePresentedRevision(presented)
  return token != null && token === revision.toLowerCase()
}

export function isUnchangedKitchenPayload(body: unknown): body is { unchanged: true; revision?: string } {
  return (
    !!body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    (body as { unchanged?: unknown }).unchanged === true
  )
}

/** La primera respuesta arma la base y no suena. Después, solo los id que no estaban. */
export function findNewOrderIds(previousIds: ReadonlySet<number> | null, nextIds: readonly number[]): number[] {
  if (previousIds == null) return []
  const fresh: number[] = []
  for (const id of nextIds) {
    if (!previousIds.has(id)) fresh.push(id)
  }
  return fresh
}

export function nextPollDelay(consecutiveFailures: number, random: () => number = Math.random): number {
  const sample = random()
  const unit = Number.isFinite(sample) ? Math.min(1, Math.max(0, sample)) : 0.5
  const jitter = 0.85 + unit * 0.3
  const exponent = Math.min(Math.max(consecutiveFailures, 0), 4)
  const base =
    consecutiveFailures <= 0 ? KITCHEN_POLL_MS : Math.min(KITCHEN_POLL_MAX_MS, KITCHEN_POLL_MS * 2 ** exponent)
  return Math.round(base * jitter)
}

export function elapsedMs(createdAt: string | null | undefined, now: number): number | null {
  if (!createdAt) return null
  const parsed = new Date(createdAt).getTime()
  if (Number.isNaN(parsed)) return null
  return Math.max(0, now - parsed)
}

export type KitchenPace = "ok" | "demorado" | "tarde"

export function kitchenPace(elapsed: number | null): KitchenPace {
  if (elapsed == null) return "ok"
  if (elapsed >= KITCHEN_LATE_MS) return "tarde"
  if (elapsed >= KITCHEN_ATTENTION_MS) return "demorado"
  return "ok"
}

export function formatElapsed(elapsed: number | null): string {
  if (elapsed == null) return ""
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return "recién"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (rest === 0) return `${hours} h`
  return `${hours} h ${rest} min`
}

export function pruneFreshUntil(freshUntil: ReadonlyMap<number, number>, now: number): Map<number, number> | null {
  let changed = false
  const next = new Map<number, number>()
  for (const [id, until] of freshUntil) {
    if (until > now) next.set(id, until)
    else changed = true
  }
  return changed ? next : null
}

/** Nuevos arriba. El resto, el que más espera primero, para que lo tarde no quede abajo. */
export function compareKitchenOrders(
  a: { id: number; elapsed: number; isNew: boolean },
  b: { id: number; elapsed: number; isNew: boolean },
): number {
  if (a.isNew !== b.isNew) return a.isNew ? -1 : 1
  if (a.elapsed !== b.elapsed) return b.elapsed - a.elapsed
  return b.id - a.id
}
