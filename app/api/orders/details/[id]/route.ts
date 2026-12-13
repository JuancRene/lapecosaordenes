import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getPedidoById, getDetallePedido } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const orderId = Number.parseInt((await params).id)
    if (isNaN(orderId)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 })
    }

    const order = await getPedidoById(orderId)
    const details = await getDetallePedido(orderId)

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    return NextResponse.json(
      {
        order,
        details,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      },
    )
  } catch (error) {
    console.error("Order Details API error:", error)
    return NextResponse.json({ error: "Failed to fetch order" }, { status: 500 })
  }
}
