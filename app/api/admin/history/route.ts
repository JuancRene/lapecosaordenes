import { enforceApiAccess } from "@/lib/guard"
import { getHistory } from "@/lib/stats"
import { HISTORY_PAGE_SIZE, readHistoryQuery } from "@/lib/stats-format"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "La consulta no es válida" }, { status: 400 })
  }

  const filters = readHistoryQuery(jsonParams(body as Record<string, unknown>))
  if (filters.error) {
    return NextResponse.json({ error: filters.error }, { status: 400 })
  }

  try {
    const history = await getHistory({
      from: filters.from,
      to: filters.to,
      turno: filters.turno,
      estado: filters.estado,
      text: filters.text,
      orderNumber: filters.orderNumber,
      limit: HISTORY_PAGE_SIZE,
      offset: (filters.page - 1) * HISTORY_PAGE_SIZE,
    })
    return NextResponse.json(
      {
        desde: filters.from,
        hasta: filters.to,
        pagina: filters.page,
        tamanio: HISTORY_PAGE_SIZE,
        total: history.total,
        pedidos: history.pedidos,
      },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch {
    console.error("Error en historial de admin")
    return NextResponse.json({ error: "No se pudo leer el historial" }, { status: 500 })
  }
}

function jsonParams(body: Record<string, unknown>) {
  return {
    get(name: string) {
      const value = body[name]
      if (typeof value === "string") return value
      if (typeof value === "number" && Number.isFinite(value)) return String(value)
      return null
    },
  }
}
