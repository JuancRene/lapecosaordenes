import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { date, adminPin } = body

    if (!adminPin) {
      return NextResponse.json({ error: "Se requiere PIN de administrador" }, { status: 403 })
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      return NextResponse.json({ error: "Se requiere una fecha" }, { status: 400 })
    }

    const sql = neon(process.env.DATABASE_URL!)
    const deleted = await sql`
      WITH doomed AS (
        SELECT id_pedido
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND TO_CHAR(COALESCE(fecha_retiro, fecha_envio), 'YYYY-MM-DD') = ${date}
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
      return NextResponse.json({ count: 0, message: "No hay pedidos completados para eliminar en esa fecha" })
    }

    return NextResponse.json({
      success: true,
      count,
      message: `${count} pedido(s) eliminado(s)`,
    })
  } catch (error) {
    console.error("Error in bulk delete:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al eliminar pedidos" },
      { status: 500 },
    )
  }
}
