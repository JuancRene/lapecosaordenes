export function roundMoney(value: number): number {
  return Math.round(value)
}

export function sumRounded(values: Array<number | null | undefined>): { total: number; pending: boolean } {
  const pending = values.some((value) => value == null || !Number.isFinite(value))
  const total = values.reduce<number>((sum, value) => sum + (value == null || !Number.isFinite(value) ? 0 : roundMoney(value)), 0)
  return { total, pending }
}

export function nullableNumber(value: unknown): number | null {
  if (value == null || value === "") return null
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Texto estable para unnest: el vacío representa NULL y el 0 se conserva. */
export function sqlNumber(value: number | null): string {
  return value == null ? "" : String(value)
}
