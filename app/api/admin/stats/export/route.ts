import { enforceApiAccess } from "@/lib/guard"
import { getHistory, getStats } from "@/lib/stats"
import {
  CSV_ROW_LIMIT,
  historialToCsv,
  readHistoryQuery,
  readStatsQuery,
  ventasToCsv,
} from "@/lib/stats-format"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  const url = new URL(request.url)
  if ((url.searchParams.get("vista") || "ventas") !== "ventas") {
    return NextResponse.json({ error: "El historial se descarga desde el botón de la pantalla." }, { status: 400 })
  }
  return ventasCsv(url.searchParams)
}

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "La consulta no es válida" }, { status: 400 })
  }
  const params = jsonParams(body as Record<string, unknown>)
  if (params.get("vista") !== "historial") {
    return ventasCsv(params)
  }

  const filters = readHistoryQuery(params)
  if (filters.error) return NextResponse.json({ error: filters.error }, { status: 400 })

  try {
    const history = await getHistory({
      from: filters.from,
      to: filters.to,
      turno: filters.turno,
      estado: filters.estado,
      text: filters.text,
      orderNumber: filters.orderNumber,
      limit: CSV_ROW_LIMIT + 1,
      offset: 0,
    })
    if (history.pedidos.length > CSV_ROW_LIMIT) {
      return NextResponse.json(
        { error: "Hay demasiados pedidos para un solo archivo. Achicá el rango de fechas." },
        { status: 400 },
      )
    }
    return csvResponse(historialToCsv(history.pedidos), `historial-${filters.from}-a-${filters.to}.csv`)
  } catch {
    console.error("Error al exportar historial de admin")
    return NextResponse.json({ error: "No se pudo armar el archivo" }, { status: 500 })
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

async function ventasCsv(params: { get(name: string): string | null }) {
  const filters = readStatsQuery(params)
  if (filters.error) return NextResponse.json({ error: filters.error }, { status: 400 })
  try {
    const report = await getStats({ from: filters.from, to: filters.to, turno: filters.turno })
    return csvResponse(ventasToCsv(report), `ventas-${filters.from}-a-${filters.to}.csv`)
  } catch {
    console.error("Error al exportar estadísticas de admin")
    return NextResponse.json({ error: "No se pudo armar el archivo" }, { status: 500 })
  }
}

function csvResponse(body: string, filename: string) {
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
