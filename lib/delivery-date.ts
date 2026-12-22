// Fecha/hora de entrega de un pedido.
//
// Los pedidos de retiro guardan la fecha en `fecha_retiro` y los de envío en
// `fecha_envio` (el otro campo queda null). Las horas se guardan como hora local
// de Argentina aunque a veces la API las serialice con "Z", así que hay que leer
// el reloj tal cual y NO pasarlo por `toISOString()` ni por `getUTCHours()`:
// en un servidor o navegador con UTC-3 eso corre el turno tres horas.
//
// Neon (`@neondatabase/serverless`) parsea las columnas `timestamp` (sin zona)
// como `Date` armado con los componentes locales (`new Date(y, m, d, h, min, s)`).
// Esos componentes SON la hora de pared guardada. Un string se lee por sus dígitos.

export type DeliveryTimestamp = string | Date | null | undefined

export interface DeliveryDateSource {
  fecha_retiro?: DeliveryTimestamp
  fecha_envio?: DeliveryTimestamp
}

export type DeliveryShift = "mañana" | "tarde"

// Mañana 08:30–13:30 y tarde 17:30–21:00 (inclusive), en minutos desde medianoche.
export const MORNING_RANGE = [8 * 60 + 30, 13 * 60 + 30] as const
export const AFTERNOON_RANGE = [17 * 60 + 30, 21 * 60] as const

export type ProductionShiftFilter = "morning" | "afternoon" | "both"

const pad = (part: number) => String(part).padStart(2, "0")

// "2026-12-23T11:00:00.000Z" o un Date del driver → texto con la hora de pared.
export function getDeliveryTimestampText(value: unknown): string | null {
  if (value == null) return null
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
  }
  if (typeof value !== "string") return null
  return value.trim() ? value : null
}

export function matchesProductionShift(value: DeliveryTimestamp, shift: ProductionShiftFilter): boolean {
  if (shift === "both") return Boolean(getDeliveryDay(value))
  return getDeliveryShift(value) === (shift === "morning" ? "mañana" : "tarde")
}

export function getDeliveryDateValue(order: DeliveryDateSource): string | null {
  return getDeliveryTimestampText(order.fecha_retiro) || getDeliveryTimestampText(order.fecha_envio)
}

// "2026-12-23T11:00:00.000Z" -> "2026-12-23"
export function getDeliveryDay(value: DeliveryTimestamp): string | null {
  const text = getDeliveryTimestampText(value)
  if (!text) return null
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : null
}

// "2026-12-23T11:00:00.000Z" -> 660
export function getDeliveryMinutes(value: DeliveryTimestamp): number | null {
  const text = getDeliveryTimestampText(value)
  if (!text) return null
  const match = text.match(/[T ](\d{2}):(\d{2})/)
  if (!match) return null
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

export function getDeliveryShift(value: DeliveryTimestamp): DeliveryShift | null {
  const minutes = getDeliveryMinutes(value)
  if (minutes === null) return null
  if (minutes >= MORNING_RANGE[0] && minutes <= MORNING_RANGE[1]) return "mañana"
  if (minutes >= AFTERNOON_RANGE[0] && minutes <= AFTERNOON_RANGE[1]) return "tarde"
  return null
}
