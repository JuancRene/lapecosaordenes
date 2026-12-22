// Textos de las tarjetas de Producción Total.
// El número grande de pedidos es el del turno elegido. Las filas de la tabla
// agrupan producto + observación + unidad, así que no son ni pedidos ni productos.

export type ProductionSummaryShift = "morning" | "afternoon" | "both"

export interface ProductionSummaryItem {
  id_producto?: number | string | null
  producto_nombre?: string | null
}

export function dayOrdersSubtitle(shift: ProductionSummaryShift, dayTotalOrders: number): string | null {
  if (shift === "both") return null
  return `de ${dayTotalOrders} en el día`
}

export function countDistinctProducts(items: ProductionSummaryItem[]): number {
  const keys = new Set<string>()
  for (const item of items) {
    if (item.id_producto != null && String(item.id_producto) !== "") {
      keys.add(`id:${item.id_producto}`)
    } else if (item.producto_nombre) {
      keys.add(`nombre:${item.producto_nombre}`)
    }
  }
  return keys.size
}

export function productionRowsLabel(rowCount: number): string {
  const noun = rowCount === 1 ? "fila" : "filas"
  return `${rowCount} ${noun} (con obs. / unidad)`
}
