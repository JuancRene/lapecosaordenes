import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

async function cleanupOrders() {
  try {
    const sql = neon(process.env.DATABASE_URL!)

    const deleted = await sql`
      WITH doomed AS (
        SELECT id_pedido
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND COALESCE(fecha_retiro, fecha_envio, hora_creacion) < NOW() - INTERVAL '7 days'
      ),
      removed_details AS (
        DELETE FROM detalle_pedido
        WHERE id_pedido IN (SELECT id_pedido FROM doomed)
        RETURNING id_detalle
      ),
      removed_orders AS (
        DELETE FROM pedidos
        WHERE id_pedido IN (SELECT id_pedido FROM doomed)
        RETURNING id_pedido
      )
      SELECT COUNT(*)::int AS count FROM removed_orders
    `

    const count = Number(deleted[0]?.count || 0)
    if (count === 0) {
      return NextResponse.json({
        count: 0,
        message: "No hay pedidos completados con más de 1 semana",
      })
    }

    console.log(`[Cleanup] Deleted ${count} completed orders older than 1 week`)

    return NextResponse.json({
      success: true,
      count,
      message: `${count} pedido(s) antiguo(s) eliminado(s) automáticamente`,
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
