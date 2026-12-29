import { describe, expect, it } from "vitest"
import { displayKg, isMissingPesoReal, isUnweighedKg } from "./kg-weight"

const unweighedFromApi = {
  cantidad: "4.000",
  peso_real: "0.000",
  subtotal: "0.00",
  precio: "29900.00",
  unidad_venta: "kg",
  vendido_por_unidad: false,
}

describe("isMissingPesoReal", () => {
  it("trata null, undefined, vacío y cero como no pesado", () => {
    expect(isMissingPesoReal(null)).toBe(true)
    expect(isMissingPesoReal(undefined)).toBe(true)
    expect(isMissingPesoReal("")).toBe(true)
    expect(isMissingPesoReal("0.000")).toBe(true)
    expect(isMissingPesoReal(0)).toBe(true)
    expect(isMissingPesoReal("0")).toBe(true)
  })

  it("acepta un peso real mayor a 0", () => {
    expect(isMissingPesoReal("1.250")).toBe(false)
    expect(isMissingPesoReal(1.25)).toBe(false)
  })
})

describe("isUnweighedKg", () => {
  it("marca como no pesado el ítem kg con peso_real '0.000'", () => {
    expect(isUnweighedKg(unweighedFromApi)).toBe(true)
  })

  it("no marca productos por unidad aunque peso_real sea 0", () => {
    expect(
      isUnweighedKg({
        cantidad: 2,
        peso_real: "0.000",
        unidad_venta: "unidad",
        vendido_por_unidad: true,
      }),
    ).toBe(false)
  })

  it("no marca un kg ya pesado", () => {
    expect(
      isUnweighedKg({
        cantidad: "4.000",
        peso_real: "3.850",
        unidad_venta: "kg",
        vendido_por_unidad: false,
      }),
    ).toBe(false)
  })
})

describe("displayKg", () => {
  it("muestra la cantidad pedida cuando el kg no está pesado", () => {
    expect(displayKg(unweighedFromApi)).toBe(4)
  })

  it("muestra peso_real cuando el kg ya se pesó", () => {
    expect(
      displayKg({
        cantidad: "4.000",
        peso_real: "3.850",
        unidad_venta: "kg",
        vendido_por_unidad: false,
      }),
    ).toBe(3.85)
  })
})
