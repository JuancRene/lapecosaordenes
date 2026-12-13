export type ShiftId = "mañana" | "tarde"

export type OnlineShift = {
  id: ShiftId
  activo: boolean
  desde: string
  hasta: string
}

export type OnlineDay = {
  fecha: string
  turnos: OnlineShift[]
}

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DAY_RE = /^(\d{4})-12-(23|24|30|31)$/

export function argentinaToday(now = new Date()): { year: number; iso: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const year = Number(parts.find((part) => part.type === "year")?.value)
  const month = parts.find((part) => part.type === "month")?.value ?? "01"
  const day = parts.find((part) => part.type === "day")?.value ?? "01"
  return { year, iso: `${year}-${month}-${day}` }
}

export function serviceYear(now = new Date()): number {
  return argentinaToday(now).year
}

export function defaultShift(id: ShiftId): OnlineShift {
  if (id === "mañana") return { id, activo: true, desde: "09:00", hasta: "14:00" }
  return { id, activo: true, desde: "17:00", hasta: "21:00" }
}

export function defaultOnlineHours(year: number): OnlineDay[] {
  return [23, 24, 30, 31].map((day) => ({
    fecha: `${year}-12-${String(day).padStart(2, "0")}`,
    turnos: [defaultShift("mañana"), defaultShift("tarde")],
  }))
}

function asShift(value: unknown, id: ShiftId): OnlineShift | null {
  if (!value || typeof value !== "object") return null
  const shift = value as { activo?: unknown; desde?: unknown; hasta?: unknown }
  if (typeof shift.activo !== "boolean") return null
  if (typeof shift.desde !== "string" || !TIME_RE.test(shift.desde)) return null
  if (typeof shift.hasta !== "string" || !TIME_RE.test(shift.hasta)) return null
  if (shift.desde >= shift.hasta) return null
  return { id, activo: shift.activo, desde: shift.desde, hasta: shift.hasta }
}

export function parseOnlineHours(raw: unknown, year = serviceYear()): { ok: true; hours: OnlineDay[] } | { ok: false; error: string } {
  const fallback = defaultOnlineHours(year)
  if (raw == null || raw === "") return { ok: true, hours: fallback }

  let parsed: unknown = raw
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { ok: false, error: "Los horarios no tienen un formato válido." }
    }
  }

  if (!Array.isArray(parsed)) return { ok: false, error: "Los horarios tienen que ser una lista de días." }
  if (parsed.length === 0) return { ok: true, hours: fallback }

  const byDate = new Map<string, OnlineDay>()
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") return { ok: false, error: "Hay un día de horario inválido." }
    const fecha = (entry as { fecha?: unknown }).fecha
    if (typeof fecha !== "string" || !DAY_RE.test(fecha)) {
      return { ok: false, error: "Solo se pueden configurar el 23, 24, 30 y 31 de diciembre." }
    }
    if (!fecha.startsWith(`${year}-`)) {
      return { ok: false, error: `Los horarios tienen que ser de diciembre de ${year}.` }
    }
    const turnosRaw = (entry as { turnos?: unknown }).turnos
    if (!Array.isArray(turnosRaw)) return { ok: false, error: "Cada día necesita los turnos mañana y tarde." }

    const mañana = asShift(
      turnosRaw.find((turno) => turno && typeof turno === "object" && (turno as { id?: unknown }).id === "mañana"),
      "mañana",
    )
    const tarde = asShift(
      turnosRaw.find((turno) => turno && typeof turno === "object" && (turno as { id?: unknown }).id === "tarde"),
      "tarde",
    )
    if (!mañana || !tarde) {
      return { ok: false, error: "Cada día tiene que tener mañana y tarde, con un horario desde–hasta." }
    }
    byDate.set(fecha, { fecha, turnos: [mañana, tarde] })
  }

  const hours = fallback.map((day) => byDate.get(day.fecha) ?? { ...day, turnos: day.turnos.map((turno) => ({ ...turno, activo: false })) })
  return { ok: true, hours }
}

/** Hora guardada en el pedido para que el rango de números caiga en el turno correcto. */
export function shiftStamp(fecha: string, shift: ShiftId): string {
  return shift === "mañana" ? `${fecha}T10:00:00` : `${fecha}T18:00:00`
}

export function dayOfStamp(stamp: string): number | null {
  const match = /^(\d{4})-12-(23|24|30|31)T/.exec(stamp)
  return match ? Number(match[2]) : null
}

export function closedShiftMessage(hours: OnlineDay[], fecha: string, shift: ShiftId, todayIso: string): string | null {
  if (!DAY_RE.test(fecha)) return "Esa fecha no está habilitada para pedir."
  if (fecha < todayIso) return "Esa fecha ya pasó."
  const day = hours.find((entry) => entry.fecha === fecha)
  const turno = day?.turnos.find((entry) => entry.id === shift)
  if (!turno?.activo) return "Ese turno está cerrado para pedidos online."
  return null
}

export function shiftLabel(shift: ShiftId): string {
  return shift === "mañana" ? "Mañana" : "Tarde"
}
