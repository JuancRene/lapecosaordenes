import { type NextRequest, NextResponse } from "next/server"
import { updateProduct, deleteProduct } from "@/lib/database"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { newId, nombre, categoria, precio, tipo_precio, imagen, permite_venta_por_unidad } = await request.json()
    const productId = Number.parseInt(id)

    console.log("[v0] Updating product:", { productId, nombre, categoria, precio, tipo_precio })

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

    console.log("[v0] Product updated successfully:", product)

    return NextResponse.json(product)
  } catch (error) {
    console.error("Error updating product:", error)
    return NextResponse.json({ error: "Error updating product" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const productId = Number.parseInt(id)
    console.log(`[v0] DELETE API called for product ID: ${productId}`)
    await deleteProduct(productId)
    console.log(`[v0] Product ${productId} deleted successfully`)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting product:", error)
    return NextResponse.json({ error: "Error deleting product" }, { status: 500 })
  }
}
