import { type NextRequest, NextResponse } from "next/server"
import { restorePedido } from "@/lib/database"

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id, 10)
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const restored = await restorePedido(orderId)
    if (!restored) {
      return NextResponse.json({ error: "El pedido no está en la papelera" }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      id_pedido: orderId,
      message: `Pedido ${orderId} restaurado`,
    })
  } catch (error) {
    console.error("Error restoring order:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al restaurar el pedido" },
      { status: 500 },
    )
  }
}
