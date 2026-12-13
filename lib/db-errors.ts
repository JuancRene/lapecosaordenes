export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? (error as { code?: unknown }).code : undefined
  if (code === "23505") return true
  const message = error instanceof Error ? error.message : String(error)
  return message.includes("duplicate key") || message.includes("23505")
}

export function rowsOf<T>(result: unknown): T[] {
  return Array.isArray(result) ? (result as T[]) : []
}
