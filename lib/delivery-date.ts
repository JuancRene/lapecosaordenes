// Fecha/hora de entrega de un pedido.
//
// Los pedidos de retiro guardan la fecha en `fecha_retiro` y los de envío en
// `fecha_envio` (el otro campo queda null). Las horas se guardan como hora local
// de Argentina aunque la API las serialice con "Z", así que hay que leer el
// string tal cual y NO pasarlo por `new Date(...).getHours()`: en un navegador
// argentino eso resta 3 horas y los turnos dejan de coincidir.

export interface DeliveryDateSource {
  fecha_retiro?: string | null
  fecha_envio?: string | null
}

export type DeliveryShift = "mañana" | "tarde"

// Mañana 08:30–13:30 y tarde 17:30–21:00 (inclusive), en minutos desde medianoche.
export const MORNING_RANGE = [8 * 60 + 30, 13 * 60 + 30] as const
export const AFTERNOON_RANGE = [17 * 60 + 30, 21 * 60] as const

export type ProductionShiftFilter = "morning" | "afternoon" | "both"

export function matchesProductionShift(value: string | null | undefined, shift: ProductionShiftFilter): boolean {
  if (shift === "both") return Boolean(getDeliveryDay(value))
  return getDeliveryShift(value) === (shift === "morning" ? "mañana" : "tarde")
}

export function getDeliveryDateValue(order: DeliveryDateSource): string | null {
  return order.fecha_retiro || order.fecha_envio || null
}

// "2026-12-23T11:00:00.000Z" -> "2026-12-23"
export function getDeliveryDay(value: string | null | undefined): string | null {
  if (!value) return null
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : null
}

// "2026-12-23T11:00:00.000Z" -> 660
export function getDeliveryMinutes(value: string | null | undefined): number | null {
  if (!value) return null
  const match = value.match(/[T ](\d{2}):(\d{2})/)
  if (!match) return null
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

export function getDeliveryShift(value: string | null | undefined): DeliveryShift | null {
  const minutes = getDeliveryMinutes(value)
  if (minutes === null) return null
  if (minutes >= MORNING_RANGE[0] && minutes <= MORNING_RANGE[1]) return "mañana"
  if (minutes >= AFTERNOON_RANGE[0] && minutes <= AFTERNOON_RANGE[1]) return "tarde"
  return null
}
