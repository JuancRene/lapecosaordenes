import { invalidateCatalogCache } from "@/lib/catalog-cache"
import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { ProductUpdateError, updateProduct, deleteProduct, getDatabase } from "@/lib/database"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"
import { parsePositiveInt, parsePositivePrice } from "@/lib/numbers"

const PRICE_TYPES = new Set(["porcion", "peso", "unidad", "kilo"])

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { id } = await params
    const body = await request.json()
    const { newId, nombre, categoria, precio, tipo_precio, imagen, permite_venta_por_unidad, descripcion } = body
    const productId = parsePositiveInt(id)
    if (productId == null) {
      return NextResponse.json({ error: "El ID del producto tiene que ser un número entero positivo." }, { status: 400 })
    }

    if (!nombre || !categoria) {
      return NextResponse.json({ error: "Nombre y categoría son requeridos." }, { status: 400 })
    }

    const parsedPrice = parsePositivePrice(precio)
    if (parsedPrice == null) {
      return NextResponse.json(
        { error: "El precio es obligatorio y tiene que ser un número mayor a 0." },
        { status: 400 },
      )
    }

    if (typeof tipo_precio !== "string" || !PRICE_TYPES.has(tipo_precio)) {
      return NextResponse.json({ error: "El tipo de precio no es válido." }, { status: 400 })
    }

    const requestedNewId = newId ?? body.id
    let parsedNewId: number | undefined
    if (requestedNewId !== undefined && requestedNewId !== null && requestedNewId !== "") {
      parsedNewId = parsePositiveInt(requestedNewId) ?? undefined
      if (parsedNewId == null) {
        return NextResponse.json(
          { error: "El ID nuevo tiene que ser un número entero positivo, sin letras ni decimales." },
          { status: 400 },
        )
      }
      if (parsedNewId === productId) parsedNewId = undefined
    }

    await ensureOnlineOrdersSchema()
    const product = await updateProduct(
      productId,
      nombre,
      categoria,
      parsedPrice,
      tipo_precio,
      imagen || "/placeholder.svg?height=200&width=200",
      parsedNewId,
      permite_venta_por_unidad || false,
    )

    const finalId = parsedNewId ?? productId
    if (typeof descripcion === "string") {
      const texto = descripcion.trim().slice(0, 500)
      const db = getDatabase()
      await db`UPDATE productos SET descripcion = ${texto || null} WHERE id_producto = ${finalId}`
    }

    invalidateCatalogCache()
    return NextResponse.json({ ...product, descripcion: typeof descripcion === "string" ? descripcion.trim() : undefined })
  } catch (error) {
    if (error instanceof ProductUpdateError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error("Error updating product:", error)
    return NextResponse.json({ error: "No se pudo actualizar el producto." }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { id } = await params
    const productId = parsePositiveInt(id)
    if (productId == null) {
      return NextResponse.json({ error: "El ID del producto tiene que ser un número entero positivo." }, { status: 400 })
    }
    await deleteProduct(productId)
    invalidateCatalogCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting product:", error)
    return NextResponse.json({ error: "No se pudo eliminar el producto." }, { status: 500 })
  }
}
