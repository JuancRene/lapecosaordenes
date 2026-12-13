import { invalidateCatalogCache } from "@/lib/catalog-cache"
import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"

export const dynamic = "force-dynamic"
export const revalidate = 0

// PATCH - Update product availability
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const body = await request.json()
    const productId = Number.parseInt((await params).id)
    const hasActivo = typeof body.activo === "boolean"
    const hasOnline = typeof body.disponible_online === "boolean"

    if (isNaN(productId)) {
      return NextResponse.json({ error: "ID de producto inválido" }, { status: 400 })
    }

    if (!hasActivo && !hasOnline) {
      return NextResponse.json({ error: "Indicá si el producto está activo o disponible online." }, { status: 400 })
    }

    await ensureOnlineOrdersSchema()
    const db = getDatabase()

    const result = hasActivo && hasOnline
      ? await db`
          UPDATE productos
          SET activo = ${body.activo}, disponible_online = ${body.disponible_online}
          WHERE id_producto = ${productId}
          RETURNING id_producto as id, nombre, activo, disponible_online
        `
      : hasOnline
        ? await db`
            UPDATE productos
            SET disponible_online = ${body.disponible_online}
            WHERE id_producto = ${productId}
            RETURNING id_producto as id, nombre, activo, disponible_online
          `
        : await db`
            UPDATE productos
            SET activo = ${body.activo}
            WHERE id_producto = ${productId}
            RETURNING id_producto as id, nombre, activo, disponible_online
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
