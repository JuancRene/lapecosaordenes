import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { getPedidosByDate } from "@/lib/database"

export async function GET(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get("date")
    const shift = searchParams.get("shift") || "both"

    if (!date) {
      return NextResponse.json({ error: "Fecha requerida" }, { status: 400 })
    }

    let orders = await getPedidosByDate(date)

    if (shift !== "both" && orders && orders.length > 0) {

      const filteredOrders = orders.filter((order) => {
        const fecha = order.fecha_retiro

        if (!fecha) {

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

        if (shift === "morning") {
          // Mañana: >= 5 y < 15 (5am a 2:59pm)
          const isMorning = hours >= 5 && hours < 15

          return isMorning
        } else if (shift === "afternoon") {
          // Tarde: >= 15 (desde las 3pm en adelante)
          const isAfternoon = hours >= 15

          return isAfternoon
        }

        return true
      })

      orders = filteredOrders
    } else {

    }

    if (orders && orders.length > 0) {

    }

    return NextResponse.json({
      orders: orders || [],
    })
  } catch (error) {
    console.error("Error fetching detailed orders:", error)
    return NextResponse.json({ error: "Error al cargar los pedidos detallados" }, { status: 500 })
  }
}
