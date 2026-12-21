import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"
import { ensureOrderSafetySchema } from "@/lib/order-safety"

async function cleanupOrders() {
  try {
    await ensureOrderSafetySchema()
    const sql = neon(process.env.DATABASE_URL!)

    const deleted = await sql`
      WITH doomed AS (
        SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente
        FROM pedidos
        WHERE LOWER(estado) = 'completado'
          AND eliminado_en IS NULL
          AND COALESCE(fecha_retiro, fecha_envio, hora_creacion) < NOW() - INTERVAL '7 days'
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
               'Enviado a la papelera por limpieza automática. El número se conserva.'
        FROM doomed d
        JOIN updated u ON u.id_pedido = d.id_pedido
        RETURNING id
      )
      SELECT COUNT(*)::int AS count FROM updated
    `

    const count = Number(deleted[0]?.count || 0)
    if (count === 0) {
      return NextResponse.json({
        count: 0,
        message: "No hay pedidos completados con más de 1 semana",
      })
    }

    console.log(`[Cleanup] Moved ${count} completed orders older than 1 week to the trash`)

    return NextResponse.json({
      success: true,
      count,
      message: `${count} pedido(s) antiguo(s) enviado(s) a la papelera`,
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
