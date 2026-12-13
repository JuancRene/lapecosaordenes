import { getCategorias, getProductos } from "@/lib/database"
import { revalidateTag, unstable_cache } from "next/cache"

export const CATALOG_PRODUCTS_TAG = "catalog-products"
export const CATALOG_CATEGORIES_TAG = "catalog-categories"

const CATALOG_SECONDS = 30

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export const getCachedProductos = unstable_cache(
  async () => plain(await getProductos()),
  ["catalog-products-v1"],
  { revalidate: CATALOG_SECONDS, tags: [CATALOG_PRODUCTS_TAG] },
)

export const getCachedCategorias = unstable_cache(
  async () => plain(await getCategorias()),
  ["catalog-categories-v1"],
  { revalidate: CATALOG_SECONDS, tags: [CATALOG_CATEGORIES_TAG] },
)

/**
 * Vence el cache en el acto. El próximo GET de productos o categorías
 * lee la base de nuevo, así un alta o un cambio se ve al guardar.
 * `{ expire: 0 }` no deja la respuesta vieja servida mientras revalida.
 */
export function invalidateCatalogCache() {
  try {
    revalidateTag(CATALOG_PRODUCTS_TAG, { expire: 0 })
    revalidateTag(CATALOG_CATEGORIES_TAG, { expire: 0 })
  } catch (error) {
    console.error("No se pudo invalidar el cache de productos:", error)
  }
}
