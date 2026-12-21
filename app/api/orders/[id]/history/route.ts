import { type NextRequest, NextResponse } from "next/server"
import { getAuditoriaPedido } from "@/lib/database"
import { formatAuditLine } from "@/lib/order-safety"

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id, 10)
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const rows = await getAuditoriaPedido(orderId)
    return NextResponse.json({
      entries: rows.map((row) => ({
        id: row.id,
        id_pedido: row.id_pedido,
        accion: row.accion,
        resumen: row.resumen,
        fecha: row.fecha,
        datos_antes: row.datos_antes,
        datos_despues: row.datos_despues,
        texto: formatAuditLine({
          accion: row.accion,
          resumen: row.resumen,
          fecha: row.fecha,
        }),
      })),
    })
  } catch (error) {
    console.error("Error fetching order history:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al obtener el historial" },
      { status: 500 },
    )
  }
}
