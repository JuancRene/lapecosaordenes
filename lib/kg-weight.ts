/** Ítem de pedido con datos de venta por kilo. Los valores pueden venir como texto desde Postgres. */
export interface KgSaleItem {
  unidad_venta?: unknown
  vendido_por_unidad?: unknown
  peso_real?: unknown
  cantidad?: unknown
  saleUnit?: unknown
}

function isTruthyFlag(value: unknown): boolean {
  return value === true || value === "true" || value === "t" || value === 1 || value === "1"
}

function isKgUnit(value: unknown): boolean {
  return value === "kg" || value === "kilo"
}

/** Venta por kilo: no es por unidad y la unidad de venta (o saleUnit) es kg. */
export function isKgSale(item: KgSaleItem | null | undefined): boolean {
  if (!item) return false
  if (isTruthyFlag(item.vendido_por_unidad)) return false
  if (item.unidad_venta === "unidad" || item.unidad_venta === "u" || item.unidad_venta === "porcion") return false
  if (item.saleUnit === "unidad" || item.saleUnit === "porcion") return false
  return isKgUnit(item.unidad_venta) || item.saleUnit === "kg"
}

/** peso_real ausente, vacío, no numérico o menor/igual a 0: todavía no se pesó. */
export function isMissingPesoReal(pesoReal: unknown): boolean {
  if (pesoReal == null) return true
  if (typeof pesoReal === "string" && pesoReal.trim() === "") return true
  const parsed = Number(pesoReal)
  return !Number.isFinite(parsed) || parsed <= 0
}

/**
 * Producto vendido por kg que todavía no se pesó.
 * Criterio: peso_real null/undefined/vacío o Number(peso_real) <= 0.
 */
export function isUnweighedKg(item: KgSaleItem | null | undefined): boolean {
  if (!isKgSale(item) || !item) return false
  return isMissingPesoReal(item.peso_real)
}

/**
 * Kilos a mostrar: si no está pesado, la cantidad pedida; si ya se pesó, peso_real.
 */
export function displayKg(item: KgSaleItem | null | undefined): number {
  if (!item) return 0
  if (isUnweighedKg(item)) {
    const ordered = Number(item.cantidad ?? 0)
    return Number.isFinite(ordered) ? ordered : 0
  }
  const weighed = Number(item.peso_real)
  if (Number.isFinite(weighed) && weighed > 0) return weighed
  const ordered = Number(item.cantidad ?? 0)
  return Number.isFinite(ordered) ? ordered : 0
}
