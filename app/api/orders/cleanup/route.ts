import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

async function cleanupOrders() {
  try {
    const sql = neon(process.env.DATABASE_URL!)

    // Calculate date 1 week ago
    const oneWeekAgo = new Date()
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)

    // Find completed orders older than 1 week
    const oldOrders = await sql`
      SELECT id_pedido 
      FROM pedidos 
      WHERE (estado = 'completado' OR estado = 'Completado')
      AND (
        fecha < ${oneWeekAgo.toISOString()}
        OR hora_creacion < ${oneWeekAgo.toISOString()}
      )
    `

    if (oldOrders.length === 0) {
      return NextResponse.json({ 
        count: 0, 
        message: "No hay pedidos completados con más de 1 semana" 
      })
    }

    const orderIds = oldOrders.map((o: any) => o.id_pedido)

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

    console.log(`[Cleanup] Deleted ${oldOrders.length} completed orders older than 1 week`)

    return NextResponse.json({
      success: true,
      count: oldOrders.length,
      message: `${oldOrders.length} pedido(s) antiguo(s) eliminado(s) automáticamente`,
    })
  } catch (error) {
    console.error("Error in automatic cleanup:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error en limpieza automática" },
      { status: 500 }
    )
  }
}

export async function POST(_request: NextRequest) {
  return cleanupOrders()
}

export async function GET() {
  return cleanupOrders()
}
