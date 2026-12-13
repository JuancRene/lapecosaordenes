import { invalidateCatalogCache } from "@/lib/catalog-cache"
import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { getProducts, createProduct, getDatabase } from "@/lib/database"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"
import { parsePositiveInt, parsePositivePrice } from "@/lib/numbers"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    await ensureOnlineOrdersSchema()
    const products = await getProducts()
    return NextResponse.json(products, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error fetching products:", error)
    return NextResponse.json({ error: "Error fetching products" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { id, nombre, categoria, precio, tipo_venta, imagen, permite_venta_por_unidad, descripcion } = await request.json()

    if (!id) {
      return NextResponse.json({ error: "El ID es obligatorio" }, { status: 400 })
    }

    const customId = parsePositiveInt(id)
    if (customId == null) {
      return NextResponse.json(
        { error: "El ID tiene que ser un número entero positivo, sin letras ni decimales." },
        { status: 400 },
      )
    }

    if (!nombre || !categoria) {
      return NextResponse.json({ error: "Nombre y categoría son requeridos" }, { status: 400 })
    }

    const parsedPrice = parsePositivePrice(precio)
    if (parsedPrice == null) {
      return NextResponse.json(
        { error: "El precio es obligatorio y tiene que ser un número mayor a 0." },
        { status: 400 },
      )
    }

    await ensureOnlineOrdersSchema()
    const product = await createProduct(
      nombre,
      categoria,
      parsedPrice,
      tipo_venta || "unidad",
      imagen || "/placeholder.svg?height=200&width=200",
      customId,
      permite_venta_por_unidad || false,
    )
    if (typeof descripcion === "string") {
      const texto = descripcion.trim().slice(0, 500)
      const db = getDatabase()
      await db`UPDATE productos SET descripcion = ${texto || null} WHERE id_producto = ${customId}`
    }
    invalidateCatalogCache()
    return NextResponse.json(product)
  } catch (error) {
    console.error("Error creating product:", error)
    if (error instanceof Error && error.message.includes("duplicate key")) {
      return NextResponse.json({ error: "Ya existe un producto con ese ID" }, { status: 400 })
    }
    return NextResponse.json({ error: "Error creating product" }, { status: 500 })
  }
}
