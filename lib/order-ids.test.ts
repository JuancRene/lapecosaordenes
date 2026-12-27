import { describe, expect, it } from "vitest"
import { getDeliveryDay, getDeliveryShift, matchesProductionShift } from "./delivery-date"
import { isPlaceholderPhone, phoneLabel, pickOrderId, pickOrderIdOrOverflow, serviceDateError, ticketRangeFor } from "./order-ids"
import { roundMoney, sumRounded } from "./order-money"
import { isCompletedStatus, normalizeOrderStatus } from "./order-status"

describe("números de pedido", () => {
  it("usa el rango de la mañana o de la tarde según la hora escrita, sin zona horaria", () => {
    expect(ticketRangeFor("2026-12-23T10:00")).toEqual({ min: 1, max: 50 })
    expect(ticketRangeFor("2026-12-23T16:00")).toEqual({ min: 51, max: 100 })
    expect(ticketRangeFor("2026-12-24T09:00")).toEqual({ min: 101, max: 250 })
    expect(ticketRangeFor("2026-12-24T16:00")).toEqual({ min: 251, max: 400 })
    expect(ticketRangeFor("2026-12-30T10:00")).toEqual({ min: 501, max: 550 })
    expect(ticketRangeFor("2026-12-30T16:00")).toEqual({ min: 551, max: 600 })
    expect(ticketRangeFor("2026-12-31T10:00")).toEqual({ min: 601, max: 750 })
    expect(ticketRangeFor("2026-12-31T16:00")).toEqual({ min: 751, max: 900 })
  })

  it("no reutiliza un número ocupado y avisa si el rango está lleno", () => {
    expect(pickOrderId([1, 2, 3, 4], { min: 1, max: 50 })).toBe(5)
    expect(pickOrderId([1], { min: 1, max: 50 })).toBe(2)
    const full = Array.from({ length: 50 }, (_, index) => index + 1)
    expect(pickOrderId(full, { min: 1, max: 50 })).toBeNull()
  })

  it("vuelve a asignar un número cuando el pedido se borró y el id quedó libre", () => {
    expect(pickOrderId([752, 753], { min: 751, max: 900 })).toBe(751)
    expect(pickOrderIdOrOverflow([752, 753], { min: 751, max: 900 })).toEqual({ id: 751, overflow: false })
  })

  it("si el rango del turno está lleno asigna el primer libre desde 901 sin pisar uno ocupado", () => {
    const fullMorning = Array.from({ length: 50 }, (_, index) => index + 1)
    expect(pickOrderIdOrOverflow([1, 2], { min: 1, max: 50 })).toEqual({ id: 3, overflow: false })
    expect(pickOrderIdOrOverflow(fullMorning, { min: 1, max: 50 })).toEqual({ id: 901, overflow: true })
    expect(pickOrderIdOrOverflow([...fullMorning, 901, 902], { min: 1, max: 50 })).toEqual({
      id: 903,
      overflow: true,
    })
    const fullAfternoon = Array.from({ length: 150 }, (_, index) => index + 101)
    expect(pickOrderIdOrOverflow([...fullAfternoon, 901], { min: 101, max: 250 })).toEqual({
      id: 902,
      overflow: true,
    })
    const fullNewYearAfternoon = Array.from({ length: 150 }, (_, index) => index + 751)
    expect(pickOrderIdOrOverflow(fullNewYearAfternoon, { min: 751, max: 900 })).toEqual({
      id: 901,
      overflow: true,
    })
  })

  it("exige un día de fiesta con hora", () => {
    expect(serviceDateError("2026-12-23T10:00", "retiro")).toBeNull()
    expect(serviceDateError("", "envio")).toMatch(/obligatoria/)
    expect(serviceDateError("2026-12-22T10:00", "retiro")).toMatch(/23, 24, 30 o 31/)
  })
})

describe("teléfono vacío o de solo ceros", () => {
  it("trata vacío y cualquier secuencia de ceros como sin teléfono", () => {
    expect(isPlaceholderPhone("")).toBe(true)
    expect(isPlaceholderPhone("   ")).toBe(true)
    expect(isPlaceholderPhone("0")).toBe(true)
    expect(isPlaceholderPhone("00")).toBe(true)
    expect(isPlaceholderPhone("000")).toBe(true)
    expect(isPlaceholderPhone("0000")).toBe(true)
    expect(isPlaceholderPhone("0-0")).toBe(true)
    expect(isPlaceholderPhone("0 0")).toBe(true)
    expect(isPlaceholderPhone("---")).toBe(true)
  })

  it("no trata un teléfono real como placeholder", () => {
    expect(isPlaceholderPhone("12")).toBe(false)
    expect(isPlaceholderPhone("5551234")).toBe(false)
    expect(isPlaceholderPhone("0001234")).toBe(false)
    expect(isPlaceholderPhone("3415550199")).toBe(false)
    expect(phoneLabel("")).toBe("Sin teléfono")
    expect(phoneLabel(null)).toBe("Sin teléfono")
    expect(phoneLabel("000")).toBe("Sin teléfono")
    expect(phoneLabel("3415550199")).toBe("3415550199")
  })
})

describe("turnos de producción", () => {
  it("deja las 21:00 en el mismo día y en el turno tarde", () => {
    expect(getDeliveryDay("2026-12-23T21:00:00.000Z")).toBe("2026-12-23")
    expect(getDeliveryDay("2026-12-23 21:00:00")).toBe("2026-12-23")
    expect(getDeliveryShift("2026-12-23T21:00:00")).toBe("tarde")
    expect(matchesProductionShift("2026-12-23T11:00:00", "morning")).toBe(true)
    expect(matchesProductionShift("2026-12-23T17:30:00", "afternoon")).toBe(true)
    expect(matchesProductionShift("2026-12-23T14:30:00", "morning")).toBe(false)
    expect(matchesProductionShift("2026-12-23T14:30:00", "afternoon")).toBe(false)
  })
})

describe("totales y estados", () => {
  it("redondea cada línea y no trata un pendiente como cero en la marca de pendiente", () => {
    expect(roundMoney(10.6) + roundMoney(10.6)).toBe(22)
    expect(sumRounded([10.4, null]).pending).toBe(true)
    expect(sumRounded([10.4, 1.2]).total).toBe(11)
  })

  it("trata Completado y completado como el mismo cierre", () => {
    expect(normalizeOrderStatus("Completado")).toBe("completado")
    expect(normalizeOrderStatus("completado")).toBe("completado")
    expect(isCompletedStatus("Completado")).toBe(true)
    expect(normalizeOrderStatus("inexistente")).toBeNull()
  })
})
