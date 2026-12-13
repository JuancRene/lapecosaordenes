import { enforceApiAccess } from "@/lib/guard"
import { getStats } from "@/lib/stats"
import { readStatsQuery } from "@/lib/stats-format"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const filters = readStatsQuery(new URL(request.url).searchParams)
  if (filters.error) {
    return NextResponse.json({ error: filters.error }, { status: 400 })
  }

  try {
    const report = await getStats({ from: filters.from, to: filters.to, turno: filters.turno })
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } })
  } catch {
    console.error("Error en estadísticas de admin")
    return NextResponse.json({ error: "No se pudieron calcular las estadísticas" }, { status: 500 })
  }
}
