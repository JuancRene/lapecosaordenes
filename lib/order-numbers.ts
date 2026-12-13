import { isUniqueViolation } from "./db-errors"

export type Shift = "mañana" | "tarde"

const SHIFT_RANGES: Record<number, Record<Shift, { min: number; max: number }>> = {
  23: { mañana: { min: 1, max: 50 }, tarde: { min: 51, max: 100 } },
  24: { mañana: { min: 101, max: 250 }, tarde: { min: 251, max: 400 } },
  30: { mañana: { min: 401, max: 450 }, tarde: { min: 451, max: 500 } },
  31: { mañana: { min: 501, max: 650 }, tarde: { min: 651, max: 800 } },
}

export function shiftFromHour(hour: number): Shift {
  return hour < 14 ? "mañana" : "tarde"
}

export function getShiftIdRange(day: number, shift: Shift): { min: number; max: number } | null {
  return SHIFT_RANGES[day]?.[shift] ?? null
}

/** Primer número libre del rango. Si no queda ninguno, null: nunca reutiliza uno ocupado. */
export function pickNextOrderId(takenIds: Iterable<number>, min: number, max: number): number | null {
  const taken = new Set<number>()
  for (const id of takenIds) {
    if (Number.isInteger(id)) taken.add(id)
  }
  for (let id = min; id <= max; id++) {
    if (!taken.has(id)) return id
  }
  return null
}

export type AllocateResult = { ok: true; id: number } | { ok: false; reason: "range_full" | "conflict" }

/**
 * Elige un id libre y lo inserta. Si otro pedido se quedó con ese número
 * en el medio, reintenta. Si el rango está lleno, no inserta ni borra nada.
 * Misma regla que usa el alta de pedidos del personal.
 */
export async function allocateUniqueId(options: {
  min: number
  max: number
  readTaken: () => Promise<number[]>
  tryInsert: (id: number) => Promise<void>
  attempts?: number
}): Promise<AllocateResult> {
  const attempts = options.attempts ?? 8
  for (let attempt = 0; attempt < attempts; attempt++) {
    const taken = await options.readTaken()
    const id = pickNextOrderId(taken, options.min, options.max)
    if (id == null) return { ok: false, reason: "range_full" }
    try {
      await options.tryInsert(id)
      return { ok: true, id }
    } catch (error) {
      if (isUniqueViolation(error) && attempt < attempts - 1) continue
      if (isUniqueViolation(error)) return { ok: false, reason: "conflict" }
      throw error
    }
  }
  return { ok: false, reason: "conflict" }
}
