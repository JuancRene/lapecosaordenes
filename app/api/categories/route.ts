import { getCachedCategorias, invalidateCatalogCache } from "@/lib/catalog-cache"
import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

async function fetchWithRetry<T>(fn: () => Promise<T>, retries = 3, delay = 1000): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)

    if (retries > 0 && (errorMessage.includes("rate limit") || errorMessage.includes("Too Many"))) {

      await new Promise((resolve) => setTimeout(resolve, delay))
      return fetchWithRetry(fn, retries - 1, delay * 2)
    }

    throw error
  }
}

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const categorias = await fetchWithRetry(() => getCachedCategorias())
    return NextResponse.json(categorias, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error fetching categories:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"

    return NextResponse.json(
      { error: "Error al cargar categorías", details: errorMessage },
      { status: errorMessage.includes("rate limit") || errorMessage.includes("Too Many") ? 429 : 500 },
    )
  }
}

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { categoria } = await request.json()

    if (!categoria || typeof categoria !== "string") {
      return NextResponse.json({ error: "Categoría requerida" }, { status: 400 })
    }

    // For now, we'll create a dummy product with the new category to ensure it exists
    // This is a simple approach since categories are derived from products
    const db = await import("@/lib/database").then((m) => m.sql())

    // Check if category already exists
    const existing = await db`SELECT 1 FROM productos WHERE categoria = ${categoria.trim()} LIMIT 1`

    if (existing.length === 0) {
      // Create a placeholder product to establish the category
      await db`
        INSERT INTO productos (nombre, categoria, precio_unitario, tipo_precio, activo, imagen)
        VALUES (${`_categoria_${categoria.trim()}`}, ${categoria.trim()}, 0, 'unidad', false, '/placeholder.svg')
      `
    }

    invalidateCatalogCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error creating category:", error)
    return NextResponse.json({ error: "Error al crear categoría" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { oldCategoria, newCategoria } = await request.json()

    if (!oldCategoria || !newCategoria || typeof oldCategoria !== "string" || typeof newCategoria !== "string") {
      return NextResponse.json({ error: "Categorías requeridas" }, { status: 400 })
    }

    const db = await import("@/lib/database").then((m) => m.sql())

    // Actualizar todos los productos con la categoría antigua a la nueva
    await db`
      UPDATE productos 
      SET categoria = ${newCategoria.trim()}
      WHERE categoria = ${oldCategoria.trim()}
    `

    invalidateCatalogCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating category:", error)
    return NextResponse.json({ error: "Error al actualizar categoría" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { categoria } = await request.json()

    if (!categoria || typeof categoria !== "string") {
      return NextResponse.json({ error: "Categoría requerida" }, { status: 400 })
    }

    const db = await import("@/lib/database").then((m) => m.sql())

    // Check if there are active products using this category
    const activeProducts = await db`
      SELECT COUNT(*) as count FROM productos 
      WHERE categoria = ${categoria.trim()} AND activo = true
    `

    if (activeProducts[0].count > 0) {
      return NextResponse.json(
        {
          error: "No se puede eliminar una categoría que tiene productos activos",
        },
        { status: 400 },
      )
    }

    // Delete placeholder products for this category
    await db`
      DELETE FROM productos 
      WHERE categoria = ${categoria.trim()} AND nombre LIKE '_categoria_%' AND activo = false
    `

    invalidateCatalogCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting category:", error)
    return NextResponse.json({ error: "Error al eliminar categoría" }, { status: 500 })
  }
}
