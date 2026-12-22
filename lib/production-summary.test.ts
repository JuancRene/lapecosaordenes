import { describe, expect, it } from "vitest"
import { countDistinctProducts, dayOrdersSubtitle, productionRowsLabel } from "./production-summary"

describe("tarjetas de producción", () => {
  it("en el día completo muestra el total y no el subtítulo", () => {
    expect(dayOrdersSubtitle("both", 180)).toBeNull()
  })

  it("en mañana o tarde aclara cuántos pedidos hay en el día", () => {
    expect(dayOrdersSubtitle("morning", 180)).toBe("de 180 en el día")
    expect(dayOrdersSubtitle("afternoon", 180)).toBe("de 180 en el día")
  })

  it("separa productos distintos de las filas por observación o unidad", () => {
    const items = [
      { id_producto: 1, producto_nombre: "Milanesa" },
      { id_producto: 1, producto_nombre: "Milanesa" },
      { id_producto: 2, producto_nombre: "Flan" },
      { id_producto: null, producto_nombre: "Sin código" },
      { id_producto: null, producto_nombre: "Sin código" },
    ]
    expect(countDistinctProducts(items)).toBe(3)
    expect(productionRowsLabel(items.length)).toBe("5 filas (con obs. / unidad)")
    expect(productionRowsLabel(1)).toBe("1 fila (con obs. / unidad)")
    expect(productionRowsLabel(86)).toBe("86 filas (con obs. / unidad)")
  })
})