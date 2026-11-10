import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"

// GET - Get all products (including inactive ones)
export async function GET() {
  try {
    const db = getDatabase()

    const products = await db`
      SELECT 
        id_producto as id,
        nombre,
        categoria,
        activo
      FROM productos
      ORDER BY categoria, nombre
    `

    return NextResponse.json(products)
  } catch (error) {
    console.error("[v0] Error fetching all products:", error)
    return NextResponse.json({ error: "Error al obtener productos" }, { status: 500 })
  }
}
