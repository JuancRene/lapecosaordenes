import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { updateProduct, deleteProduct } from "@/lib/database"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { id } = await params
    const { newId, nombre, categoria, precio, tipo_precio, imagen, permite_venta_por_unidad } = await request.json()
    const productId = Number.parseInt(id)

    if (!nombre || !categoria) {
      return NextResponse.json({ error: "Nombre y categoría son requeridos" }, { status: 400 })
    }

    if (!precio || Number.parseFloat(precio) <= 0) {
      return NextResponse.json({ error: "El precio es obligatorio y debe ser mayor a 0" }, { status: 400 })
    }

    const product = await updateProduct(
      productId,
      nombre,
      categoria,
      Number.parseFloat(precio),
      tipo_precio,
      imagen || "/placeholder.svg?height=200&width=200",
      newId ? Number.parseInt(newId) : undefined,
      permite_venta_por_unidad || false,
    )

    return NextResponse.json(product)
  } catch (error) {
    console.error("Error updating product:", error)
    return NextResponse.json({ error: "Error updating product" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { id } = await params
    const productId = Number.parseInt(id)

    await deleteProduct(productId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting product:", error)
    return NextResponse.json({ error: "Error deleting product" }, { status: 500 })
  }
}
