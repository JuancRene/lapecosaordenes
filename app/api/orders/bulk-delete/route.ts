import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"
import { ensureOrderSafetySchema } from "@/lib/order-safety"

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

    await ensureOrderSafetySchema()
    const sql = neon(process.env.DATABASE_URL!)
    const deleted = await sql`
      WITH doomed AS (
        SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND eliminado_en IS NULL
          AND TO_CHAR(COALESCE(fecha_retiro, fecha_envio), 'YYYY-MM-DD') = ${date}::text
      ),
      updated AS (
        UPDATE pedidos
        SET eliminado_en = NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
        WHERE id_pedido IN (SELECT id_pedido FROM doomed)
          AND eliminado_en IS NULL
        RETURNING id_pedido
      ),
      audited AS (
        INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, resumen)
        SELECT d.id_pedido, 'eliminado',
               jsonb_build_object(
                 'estado', d.estado,
                 'total', d.total,
                 'nombre_cliente', d.nombre_cliente,
                 'apellido_cliente', d.apellido_cliente
               ),
               'Enviado a la papelera por limpieza de completados. El número se conserva.'
        FROM doomed d
        JOIN updated u ON u.id_pedido = d.id_pedido
        RETURNING id
      )
      SELECT COUNT(*)::int AS count FROM updated
    `

    const count = Number(deleted[0]?.count || 0)
    if (count === 0) {
      return NextResponse.json({ count: 0, message: "No hay pedidos completados para enviar a la papelera en esa fecha" })
    }

    return NextResponse.json({
      success: true,
      count,
      message: `${count} pedido(s) enviado(s) a la papelera`,
    })
  } catch (error) {
    console.error("Error in bulk delete:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al enviar pedidos a la papelera" },
      { status: 500 },
    )
  }
}
