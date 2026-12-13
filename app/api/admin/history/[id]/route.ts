import { enforceApiAccess } from "@/lib/guard"
import { getOrderDetail } from "@/lib/stats"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const raw = (await params).id
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0 || id > 1_000_000_000) {
    return NextResponse.json({ error: "El número de pedido no es válido" }, { status: 400 })
  }

  try {
    const order = await getOrderDetail(id)
    if (!order) return NextResponse.json({ error: "No encontramos ese pedido" }, { status: 404 })
    return NextResponse.json(order, { headers: { "Cache-Control": "no-store" } })
  } catch {
    console.error("Error en detalle de historial de admin")
    return NextResponse.json({ error: "No se pudo leer el pedido" }, { status: 500 })
  }
}
