import { type NextRequest, NextResponse } from "next/server"
import { calculatePedidoTotal } from "@/lib/database"

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const orderId = Number.parseInt(params.id)

    if (isNaN(orderId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    await calculatePedidoTotal(orderId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error recalculating total:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
