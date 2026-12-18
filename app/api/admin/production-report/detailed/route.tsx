import { type NextRequest, NextResponse } from "next/server"
import { getPedidosByDate } from "@/lib/database"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get("date")
    const shift = searchParams.get("shift") || "both"

    if (!date) {
      return NextResponse.json({ error: "Fecha requerida" }, { status: 400 })
    }

    console.log("[v0] Fetching detailed orders for date:", date, "shift:", shift)

    let orders = await getPedidosByDate(date)

    console.log("[v0] Total orders from database:", orders?.length || 0)

    if (shift !== "both" && orders && orders.length > 0) {
      console.log("[v0] Applying shift filter:", shift)

      const filteredOrders = orders.filter((order) => {
        // Retiro usa fecha_retiro; envío usa fecha_envio
        const fecha = order.fecha_retiro || order.fecha_envio

        if (!fecha) {
          console.log(`[v0] Order ${order.id_pedido} has no fecha_retiro/fecha_envio, excluding it`)
          return false
        }

        let hours = 0
        if (typeof fecha === "string" && fecha.includes("T")) {
          const timePart = fecha.split("T")[1]
          if (timePart) {
            const [hoursStr] = timePart.split(":")
            hours = Number.parseInt(hoursStr, 10)
          }
        } else {
          // Fallback para otros formatos
          const fechaObj = new Date(fecha)
          hours = fechaObj.getHours()
        }

        console.log(`[v0] Order ${order.id_pedido} tipo: ${order.tipo_pedido}, fecha: ${fecha}, hours: ${hours}`)

        if (shift === "morning") {
          // Mañana: >= 5 y < 15 (5am a 2:59pm)
          const isMorning = hours >= 5 && hours < 15
          console.log(`[v0] Order ${order.id_pedido} is morning? ${isMorning}`)
          return isMorning
        } else if (shift === "afternoon") {
          // Tarde: >= 15 (desde las 3pm en adelante)
          const isAfternoon = hours >= 15
          console.log(`[v0] Order ${order.id_pedido} is afternoon? ${isAfternoon}`)
          return isAfternoon
        }

        return true
      })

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
