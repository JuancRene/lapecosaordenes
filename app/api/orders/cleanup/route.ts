import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"
import { ensureOrderSafetySchema } from "@/lib/order-safety"

async function cleanupOrders() {
  try {
    await ensureOrderSafetySchema()
    const sql = neon(process.env.DATABASE_URL!)

    const deleted = await sql`
      WITH doomed AS (
        SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente, telefono_cliente, tipo_pedido
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND eliminado_en IS NULL
          AND COALESCE(fecha_retiro, fecha_envio, hora_creacion) < NOW() - INTERVAL '7 days'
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
               'Eliminado definitivamente por limpieza automática. El número queda libre.'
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
      return NextResponse.json({
        count: 0,
        message: "No hay pedidos completados con más de 1 semana",
      })
    }

    console.log(`[Cleanup] Deleted ${count} completed orders older than 1 week`)

    return NextResponse.json({
      success: true,
      count,
      message: `${count} pedido(s) antiguo(s) eliminado(s) definitivamente`,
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
