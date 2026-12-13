import { invalidateCatalogCache } from "@/lib/catalog-cache"
import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0

// PATCH - Update product availability
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { activo } = await request.json()
    const productId = Number.parseInt((await params).id)

    if (isNaN(productId)) {
      return NextResponse.json({ error: "ID de producto inválido" }, { status: 400 })
    }

    if (typeof activo !== "boolean") {
      return NextResponse.json({ error: "El campo 'activo' debe ser un booleano" }, { status: 400 })
    }

    const db = getDatabase()

    const result = await db`
      UPDATE productos
      SET activo = ${activo}
      WHERE id_producto = ${productId}
      RETURNING id_producto as id, nombre, activo
    `

    if (result.length === 0) {
      return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 })
    }

    invalidateCatalogCache()
    return NextResponse.json(result[0], {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error updating product availability:", error)
    return NextResponse.json({ error: "Error al actualizar disponibilidad del producto" }, { status: 500 })
  }
}
