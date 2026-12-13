const MAX_INT = 2147483647

/** Entero positivo estricto. Rechaza NaN, vacíos, decimales y textos como "12abc". */
export function parsePositiveInt(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value <= 0 || value > MAX_INT) return null
    return value
  }
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed > MAX_INT) return null
  return parsed
}

/** Precio mayor a cero. Acepta coma o punto decimal. Rechaza NaN y texto mezclado. */
export function parsePositivePrice(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null
    return value
  }
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || /nan/i.test(trimmed)) return null
  const normalized = trimmed.replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return parsed
}

/**
 * Número finito o null si el campo viene vacío / pendiente.
 * Devuelve undefined cuando el texto no es un número (para no guardar NaN).
 */
export function optionalFinite(value: unknown): number | null | undefined {
  if (value == null || value === "" || value === "pendiente") return null
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.toLowerCase() === "pendiente") return null
  const parsed = Number(trimmed.replace(",", "."))
  return Number.isFinite(parsed) ? parsed : undefined
}

export function finiteNumber(value: unknown, fallback = 0): number {
  const parsed = optionalFinite(value)
  return typeof parsed === "number" ? parsed : fallback
}

/** Precio de cero o más. El costo de envío puede ser 0. */
export function parseNonNegativePrice(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null
    return value
  }
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || /nan/i.test(trimmed)) return null
  const normalized = trimmed.replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return parsed
}
