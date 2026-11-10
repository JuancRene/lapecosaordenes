import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { date, adminPin } = body

    if (!adminPin) {
      return NextResponse.json(
        { error: "Se requiere PIN de administrador" },
        { status: 403 }
      )
    }

    if (!date) {
      return NextResponse.json(
        { error: "Se requiere una fecha" },
        { status: 400 }
      )
    }

    const sql = neon(process.env.DATABASE_URL!)

    // Get orders for the specified date
    const orders = await sql`
      SELECT id_pedido 
      FROM pedidos 
      WHERE DATE(fecha) = DATE(${date})
      OR DATE(hora_creacion) = DATE(${date})
    `

    if (orders.length === 0) {
      return NextResponse.json({ count: 0, message: "No hay pedidos para eliminar en esa fecha" })
    }

    const orderIds = orders.map((o: any) => o.id_pedido)

    // Delete order details first
    await sql`
      DELETE FROM detalle_pedido 
      WHERE id_pedido = ANY(${orderIds})
    `

    // Delete orders
    await sql`
      DELETE FROM pedidos 
      WHERE id_pedido = ANY(${orderIds})
    `

    return NextResponse.json({
      success: true,
      count: orders.length,
      message: `${orders.length} pedido(s) eliminado(s)`,
    })
  } catch (error) {
    console.error("Error in bulk delete:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al eliminar pedidos" },
      { status: 500 }
    )
  }
}
