import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { calculatePedidoTotal } from "@/lib/database"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const orderId = Number.parseInt((await params).id)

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
