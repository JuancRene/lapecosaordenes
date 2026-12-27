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
        SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente, telefono_cliente, tipo_pedido
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND eliminado_en IS NULL
          AND TO_CHAR(COALESCE(fecha_retiro, fecha_envio), 'YYYY-MM-DD') = ${date}::text
      ),
      audited AS (
        INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, resumen)
        SELECT d.id_pedido, 'bulk_delete',
               jsonb_build_object(
                 'estado', d.estado,
                 'total', d.total,
                 'nombre_cliente', d.nombre_cliente,
                 'apellido_cliente', d.apellido_cliente,
                 'telefono_cliente', d.telefono_cliente,
                 'tipo_pedido', d.tipo_pedido,
                 'detalles', COALESCE((
                   SELECT jsonb_agg(
                     jsonb_build_object(
                       'id_producto', det.id_producto,
                       'cantidad', det.cantidad,
                       'precio', det.precio,
                       'subtotal', det.subtotal,
                       'unidad_venta', det.unidad_venta
                     )
                     ORDER BY det.id_detalle
                   )
                   FROM detalle_pedido det
                   WHERE det.id_pedido = d.id_pedido
                 ), '[]'::jsonb)
               ),
               'Eliminado definitivamente por limpieza de completados. El número queda libre.'
        FROM doomed d
        RETURNING id_pedido
      ),
      removed_details AS (
        DELETE FROM detalle_pedido
        WHERE id_pedido IN (SELECT id_pedido FROM audited)
        RETURNING id_detalle
      ),
      removed_orders AS (
        DELETE FROM pedidos
        WHERE id_pedido IN (SELECT id_pedido FROM audited)
          AND (SELECT COUNT(*) FROM removed_details) >= 0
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
      message: `${count} pedido(s) eliminado(s) definitivamente`,
    })
  } catch (error) {
    console.error("Error in bulk delete:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al eliminar pedidos" },
      { status: 500 },
    )
  }
}
