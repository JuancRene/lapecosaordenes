import { describe, it, expect } from "vitest"
import {
  AFTERNOON_RANGE,
  getDeliveryDateValue,
  getDeliveryDay,
  getDeliveryMinutes,
  getDeliveryShift,
  getDeliveryTimestampText,
  matchesProductionShift,
  MORNING_RANGE,
  type ProductionShiftFilter,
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

  it("lee la hora de pared de un Date y no la hora UTC", () => {
    // 21:00 local en Argentina es el día siguiente en UTC. toISOString correría el turno.
    const cierre = new Date(2026, 11, 24, 21, 0, 0)
    expect(getDeliveryTimestampText(cierre)).toBe("2026-12-24T21:00:00")
    expect(getDeliveryDay(cierre)).toBe("2026-12-24")
    expect(getDeliveryMinutes(cierre)).toBe(21 * 60)
    expect(getDeliveryShift(cierre)).toBe("tarde")

    const mediodia = new Date(2026, 11, 24, 11, 0, 0)
    expect(getDeliveryTimestampText(mediodia)).toBe("2026-12-24T11:00:00")
    expect(getDeliveryShift(mediodia)).toBe("mañana")
  })

  it("clasifica un Date en los bordes de cada turno", () => {
    expect(getDeliveryShift(new Date(2026, 11, 24, 8, 30, 0))).toBe("mañana")
    expect(getDeliveryShift(new Date(2026, 11, 24, 8, 29, 0))).toBeNull()
    expect(getDeliveryShift(new Date(2026, 11, 24, 13, 30, 0))).toBe("mañana")
    expect(getDeliveryShift(new Date(2026, 11, 24, 13, 31, 0))).toBeNull()
    expect(getDeliveryShift(new Date(2026, 11, 24, 17, 30, 0))).toBe("tarde")
    expect(getDeliveryShift(new Date(2026, 11, 24, 17, 29, 0))).toBeNull()
    expect(getDeliveryShift(new Date(2026, 11, 24, 21, 0, 0))).toBe("tarde")
    expect(getDeliveryShift(new Date(2026, 11, 24, 21, 1, 0))).toBeNull()
  })

  it("acepta null, undefined y un Date inválido sin tirar", () => {
    expect(getDeliveryDay(undefined)).toBeNull()
    expect(getDeliveryMinutes(undefined)).toBeNull()
    expect(getDeliveryShift(undefined)).toBeNull()
    expect(getDeliveryTimestampText(new Date(Number.NaN))).toBeNull()
    expect(getDeliveryShift(new Date(Number.NaN))).toBeNull()
    expect(getDeliveryMinutes({} as unknown as string)).toBeNull()
    expect(() => matchesProductionShift(new Date(2026, 11, 24, 11, 0, 0), "morning")).not.toThrow()
  })
})

describe("getDeliveryDateValue con Date", () => {
  it("prefiere fecha_retiro y devuelve la hora de pared", () => {
    expect(
      getDeliveryDateValue({
        fecha_retiro: new Date(2026, 11, 24, 8, 30, 0),
        fecha_envio: new Date(2026, 11, 24, 17, 30, 0),
      }),
    ).toBe("2026-12-24T08:30:00")
  })

  it("usa fecha_envio cuando el retiro viene vacío", () => {
    expect(
      getDeliveryDateValue({
        fecha_retiro: null,
        fecha_envio: new Date(2026, 11, 24, 17, 30, 0),
      }),
    ).toBe("2026-12-24T17:30:00")
    expect(getDeliveryDateValue({ fecha_retiro: undefined, fecha_envio: undefined })).toBeNull()
  })
})

describe("matchesProductionShift", () => {
  const shifts: ProductionShiftFilter[] = ["morning", "afternoon", "both"]

  const includedBySqlWindow = (minutes: number, shift: ProductionShiftFilter) => {
    if (shift === "both") return true
    const [start, end] = shift === "morning" ? MORNING_RANGE : AFTERNOON_RANGE
    return minutes >= start && minutes <= end
  }

  it("coincide con el BETWEEN de SQL en cada minuto del día, con string y con Date", () => {
    for (let minutes = 0; minutes < 24 * 60; minutes += 1) {
      const hour = Math.floor(minutes / 60)
      const minute = minutes % 60
      const hh = String(hour).padStart(2, "0")
      const mm = String(minute).padStart(2, "0")
      const asString = `2026-12-24T${hh}:${mm}:00`
      const asDate = new Date(2026, 11, 24, hour, minute, 0)
      for (const shift of shifts) {
        const sql = includedBySqlWindow(minutes, shift)
        expect(matchesProductionShift(asString, shift), `${asString} ${shift}`).toBe(sql)
        expect(matchesProductionShift(asDate, shift), `Date ${hh}:${mm} ${shift}`).toBe(sql)
      }
    }
  })

  it("cuenta igual un pedido de retiro en Date y uno de envío en string", () => {
    const orders = [
      { fecha_retiro: new Date(2026, 11, 24, 11, 0, 0), fecha_envio: null },
      { fecha_retiro: null, fecha_envio: "2026-12-24T17:30:00" },
      { fecha_retiro: "2026-12-24T08:30:00.000Z", fecha_envio: null },
      { fecha_retiro: new Date(2026, 11, 24, 21, 0, 0), fecha_envio: null },
      { fecha_retiro: "2026-12-24T14:00:00", fecha_envio: null },
      { fecha_retiro: null, fecha_envio: null },
    ]
    const count = (shift: ProductionShiftFilter) =>
      orders.filter((order) => matchesProductionShift(getDeliveryDateValue(order), shift)).length

    expect(count("both")).toBe(5)
    expect(count("morning")).toBe(2)
    expect(count("afternoon")).toBe(2)
    expect(count("morning") + count("afternoon")).toBeLessThan(count("both"))
  })

  it("no incluye null ni undefined en ningún turno", () => {
    expect(matchesProductionShift(null, "both")).toBe(false)
    expect(matchesProductionShift(undefined, "morning")).toBe(false)
    expect(matchesProductionShift(undefined, "afternoon")).toBe(false)
  })
})
