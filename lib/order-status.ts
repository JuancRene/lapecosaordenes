export const ORDER_STATUSES = [
  "pendiente",
  "en cocina",
  "para retirar",
  "para enviar",
  "completado",
  "cancelado",
  "activo",
] as const

export function normalizeOrderStatus(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const canonical = trimmed.toLowerCase()
  if (!ORDER_STATUSES.includes(canonical as (typeof ORDER_STATUSES)[number])) return null
  return canonical
}

export function isCompletedStatus(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === "completado"
}
