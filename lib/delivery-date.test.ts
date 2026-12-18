import { describe, it, expect } from "vitest"
import {
  getDeliveryDateValue,
  getDeliveryDay,
  getDeliveryMinutes,
  getDeliveryShift,
} from "./delivery-date"

describe("getDeliveryDateValue", () => {
  it("usa fecha_retiro en un retiro", () => {
    expect(getDeliveryDateValue({ fecha_retiro: "2026-12-23T08:30:00.000Z", fecha_envio: null })).toBe(
      "2026-12-23T08:30:00.000Z",
    )
  })

  it("usa fecha_envio en un envío (fecha_retiro null)", () => {
    expect(getDeliveryDateValue({ fecha_retiro: null, fecha_envio: "2026-12-23T11:00:00.000Z" })).toBe(
      "2026-12-23T11:00:00.000Z",
    )
  })

  it("devuelve null si no hay ninguna fecha", () => {
    expect(getDeliveryDateValue({})).toBeNull()
    expect(getDeliveryDateValue({ fecha_retiro: null, fecha_envio: null })).toBeNull()
  })
})

describe("getDeliveryDay", () => {
  it("extrae el día del string sin convertir zona horaria", () => {
    expect(getDeliveryDay("2026-12-23T11:00:00.000Z")).toBe("2026-12-23")
    expect(getDeliveryDay("2026-12-23 08:30:00")).toBe("2026-12-23")
  })

  it("devuelve null con valores vacíos o inválidos", () => {
    expect(getDeliveryDay(null)).toBeNull()
    expect(getDeliveryDay("")).toBeNull()
    expect(getDeliveryDay("sin fecha")).toBeNull()
  })
})

describe("getDeliveryMinutes", () => {
  it("lee la hora tal cual está guardada", () => {
    expect(getDeliveryMinutes("2026-12-23T11:00:00.000Z")).toBe(660)
    expect(getDeliveryMinutes("2026-12-23 17:30:00")).toBe(1050)
  })

  it("devuelve null si no hay hora", () => {
    expect(getDeliveryMinutes(null)).toBeNull()
    expect(getDeliveryMinutes("2026-12-23")).toBeNull()
  })
})

describe("getDeliveryShift", () => {
  it("clasifica los horarios habituales de retiro", () => {
    expect(getDeliveryShift("2026-12-23T08:30:00.000Z")).toBe("mañana")
    expect(getDeliveryShift("2026-12-23T17:30:00.000Z")).toBe("tarde")
  })

  it("clasifica los horarios por defecto del envío (11:00 y 17:30)", () => {
    expect(getDeliveryShift("2026-12-23T11:00:00.000Z")).toBe("mañana")
    expect(getDeliveryShift("2026-12-23T17:30:00.000Z")).toBe("tarde")
  })

  it("incluye los bordes de cada turno", () => {
    expect(getDeliveryShift("2026-12-23T13:30:00.000Z")).toBe("mañana")
    expect(getDeliveryShift("2026-12-23T21:00:00.000Z")).toBe("tarde")
  })

  it("devuelve null fuera de los turnos o sin fecha", () => {
    expect(getDeliveryShift("2026-12-23T08:29:00.000Z")).toBeNull()
    expect(getDeliveryShift("2026-12-23T14:00:00.000Z")).toBeNull()
    expect(getDeliveryShift("2026-12-23T21:01:00.000Z")).toBeNull()
    expect(getDeliveryShift(null)).toBeNull()
  })

  it("no depende de la zona horaria del navegador", () => {
    const original = process.env.TZ
    process.env.TZ = "America/Argentina/Buenos_Aires"
    try {
      expect(getDeliveryShift("2026-12-23T08:30:00.000Z")).toBe("mañana")
      expect(getDeliveryShift("2026-12-23T17:30:00.000Z")).toBe("tarde")
    } finally {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    }
  })
})
