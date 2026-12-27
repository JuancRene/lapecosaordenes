import { type NextRequest, NextResponse } from "next/server"
import { getPedidosByDate } from "@/lib/database"
import { withDbRetry } from "@/lib/db-retry"
import { getDeliveryDateValue, matchesProductionShift } from "@/lib/delivery-date"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get("date")
    const shift = searchParams.get("shift") || "both"

    if (!date) {
      return NextResponse.json({ error: "Fecha requerida" }, { status: 400 })
    }

    console.log("[v0] Fetching detailed orders for date:", date, "shift:", shift)

    let orders = await withDbRetry(() => getPedidosByDate(date))

    console.log("[v0] Total orders from database:", orders?.length || 0)

    if (shift !== "both" && orders && orders.length > 0) {
      const shiftFilter = shift === "morning" || shift === "afternoon" ? shift : "both"
      const filteredOrders = orders.filter((order) =>
        matchesProductionShift(getDeliveryDateValue(order), shiftFilter),
      )

      console.log("[v0] After shift filter:", filteredOrders.length, "orders (was", orders.length, ")")
      orders = filteredOrders
    } else {
      console.log("[v0] No shift filter applied (shift=both)")
    }

    console.log("[v0] Returning", orders?.length || 0, "orders")
    if (orders && orders.length > 0) {
      console.log("[v0] First order:", {
        id: orders[0].id_pedido,
        fecha_retiro: orders[0].fecha_retiro,
        items: orders[0].items?.length,
      })
    }

    return NextResponse.json({
      orders: orders || [],
    })
  } catch (error) {
    console.error("[v0] Error fetching detailed orders:", error)
    return NextResponse.json({ error: "Error al cargar los pedidos detallados" }, { status: 500 })
  }
}
