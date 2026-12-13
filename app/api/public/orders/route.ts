import { enforceApiAccess } from "@/lib/guard"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"
import { createOnlineOrder } from "@/lib/online-store"
import { clientIp, isHoneypotTripped, readPublicOrder, sameOriginRequest, submittedTooFast } from "@/lib/online-order"
import { allowPublicHit, rateKey } from "@/lib/public-rate-limit"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

const JSON_HEADERS = { "Cache-Control": "no-store" }

function reject(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: JSON_HEADERS })
}

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    if (!sameOriginRequest(request)) return reject("No se pudo enviar el pedido.", 403)
    if (!(request.headers.get("content-type") || "").includes("application/json")) {
      return reject("No se pudo enviar el pedido.", 415)
    }

    const body = (await request.json()) as unknown
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reject("El pedido no tiene un formato válido.", 400)
    }

    const record = body as Record<string, unknown>
    if (isHoneypotTripped(record) || submittedTooFast(record.formulario_en)) {
      return reject("No se pudo enviar el pedido.", 400)
    }

    const parsed = readPublicOrder(record)
    if (!parsed.ok) return reject(parsed.error, 400)

    await ensureOnlineOrdersSchema()
    const ipAllowed = await allowPublicHit(rateKey("ip", clientIp(request)), 8, 10 * 60)
    if (!ipAllowed) return reject("Esperá un momento y volvé a intentar.", 429)

    const phoneAllowed = await allowPublicHit(rateKey("tel", parsed.order.telefono), 4, 60 * 60)
    if (!phoneAllowed) return reject("Esperá un momento y volvé a intentar.", 429)

    const result = await createOnlineOrder(parsed.order)
    return NextResponse.json(result.body, { status: result.status, headers: JSON_HEADERS })
  } catch (error) {
    console.error("Public order error:", error instanceof Error ? error.message : "unknown")
    return reject("No se pudo enviar el pedido. Probá de nuevo en un rato.", 500)
  }
}
