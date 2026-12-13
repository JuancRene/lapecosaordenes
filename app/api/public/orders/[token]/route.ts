import { enforceApiAccess } from "@/lib/guard"
import { getPublicOrderStatus } from "@/lib/online-store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

const TOKEN_RE = /^[a-f0-9]{64}$/

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const { token } = await params
    if (!TOKEN_RE.test(token)) {
      return NextResponse.json({ error: "No encontramos ese pedido." }, { status: 404, headers: { "Cache-Control": "no-store" } })
    }

    const order = await getPublicOrderStatus(token)
    if (!order) {
      return NextResponse.json({ error: "No encontramos ese pedido." }, { status: 404, headers: { "Cache-Control": "no-store" } })
    }

    return NextResponse.json(order, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("Public order status error:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "No se pudo consultar el pedido." }, { status: 500 })
  }
}
