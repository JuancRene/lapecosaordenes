// Números de ticket de las fiestas: se leen del texto de la fecha, sin `new Date()`,
// para que el turno no dependa de la zona horaria del servidor.
// Mañana es antes de las 14:00. Los reportes de cocina usan otra ventana
// (08:30–13:30 y 17:30–21:00) definida en delivery-date.ts.

export interface IdRange {
  min: number
  max: number
}

export interface DeliveryClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export const ORDER_ID_LOCK = 8605123

export function parseDeliveryClock(value: string): DeliveryClock | null {
  const match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null
  const check = new Date(year, month - 1, day)
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) return null
  return { year, month, day, hour, minute }
}

export function isServiceDay(month: number, day: number): boolean {
  return month === 12 && (day === 23 || day === 24 || day === 30 || day === 31)
}

export function serviceDateError(value: unknown, kind: "retiro" | "envio"): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return kind === "envio"
      ? "La fecha y la hora de envío son obligatorias."
      : "La fecha y la hora de retiro son obligatorias."
  }
  const clock = parseDeliveryClock(value)
  if (!clock || !isServiceDay(clock.month, clock.day)) {
    return "La fecha debe ser un día válido: 23, 24, 30 o 31, con una hora válida."
  }
  return null
}

export function timestampFromClock(value: string): string | null {
  const clock = parseDeliveryClock(value)
  if (!clock) return null
  const pad = (part: number) => String(part).padStart(2, "0")
  return `${clock.year}-${pad(clock.month)}-${pad(clock.day)}T${pad(clock.hour)}:${pad(clock.minute)}:00`
}

export function ticketShift(hour: number): "mañana" | "tarde" {
  return hour < 14 ? "mañana" : "tarde"
}

export function ticketIdRange(day: number, shift: "mañana" | "tarde"): IdRange | null {
  if (day === 23) return shift === "mañana" ? { min: 1, max: 50 } : { min: 51, max: 100 }
  if (day === 24) return shift === "mañana" ? { min: 101, max: 250 } : { min: 251, max: 400 }
  if (day === 30) return shift === "mañana" ? { min: 401, max: 450 } : { min: 451, max: 500 }
  if (day === 31) return shift === "mañana" ? { min: 501, max: 650 } : { min: 651, max: 800 }
  return null
}

export function ticketRangeFor(value: string): IdRange | null {
  const clock = parseDeliveryClock(value)
  if (!clock || !isServiceDay(clock.month, clock.day)) return null
  return ticketIdRange(clock.day, ticketShift(clock.hour))
}

/** Primer id del rango que no está tomado en toda la tabla. Null si el rango está lleno. Nunca reutiliza un id ocupado. */
export function pickOrderId(taken: Iterable<number>, range: IdRange): number | null {
  const used = new Set(taken)
  for (let id = range.min; id <= range.max; id += 1) {
    if (!used.has(id)) return id
  }
  return null
}

/** Numeración extra cuando el rango del turno está lleno. 801 queda libre del 1–800 de las fiestas. */
export const OVERFLOW_ID_MIN = 801
export const OVERFLOW_ID_MAX = 9999

export function pickOverflowOrderId(
  taken: Iterable<number>,
  min = OVERFLOW_ID_MIN,
  max = OVERFLOW_ID_MAX,
): number | null {
  const used = new Set(taken)
  for (let id = min; id <= max; id += 1) {
    if (!used.has(id)) return id
  }
  return null
}

/** El rango del turno primero. Si está lleno, el primer número libre desde 801. Nunca pisa un id ocupado, tampoco uno en la papelera. */
export function pickOrderIdOrOverflow(
  taken: Iterable<number>,
  range: IdRange,
): { id: number; overflow: boolean } | null {
  const primary = pickOrderId(taken, range)
  if (primary != null) return { id: primary, overflow: false }
  const extra = pickOverflowOrderId(taken)
  if (extra != null) return { id: extra, overflow: true }
  return null
}

/** Vacío, o solo ceros, espacios y guiones: no identifica a un cliente. */
export function isPlaceholderPhone(phone: string): boolean {
  const digits = String(phone ?? "").replace(/\D/g, "")
  return digits.length === 0 || /^0+$/.test(digits)
}

/** Texto para mostrar un teléfono vacío, nulo o de solo ceros. */
export function phoneLabel(phone: string | null | undefined): string {
  if (typeof phone !== "string" || isPlaceholderPhone(phone)) return "Sin teléfono"
  return phone.trim()
}

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, "")
}

export const MIN_NEW_PHONE_DIGITS = 6
