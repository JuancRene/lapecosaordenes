import { experimental_transcribe as transcribe } from "ai"
import { enforceApiAccess } from "@/lib/guard"
import { readSession } from "@/lib/session"
import {
  aiGatewayConfigured,
  ensureGatewayOidc,
  GATEWAY_UNAVAILABLE,
  isGatewayAuthOrCreditError,
  ORDER_AUDIO_MAX_BYTES,
  ORDER_TRANSCRIBE_MODEL,
} from "@/lib/order-chat-config"
import { allowChatHit } from "@/lib/order-chat-limit"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const SIN_DICTADO = "Tu navegador no soporta dictado"

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  const session = await readSession(request)
  if (!allowChatHit(`audio:${session?.id ?? "anon"}`, Date.now(), 12)) {
    return Response.json({ error: "Demasiados audios. Esperá un momento." }, { status: 429 })
  }
  if (!aiGatewayConfigured()) {
    return Response.json({ error: SIN_DICTADO, codigo: "sin-dictado" }, { status: 501 })
  }
  await ensureGatewayOidc(request)

  const form = await request.formData().catch(() => null)
  const file = form?.get("audio")
  if (!(file instanceof File)) {
    return Response.json({ error: "No llegó el audio." }, { status: 400 })
  }
  if (file.size > ORDER_AUDIO_MAX_BYTES) {
    return Response.json({ error: "El audio es demasiado largo." }, { status: 413 })
  }

  try {
    const audio = new Uint8Array(await file.arrayBuffer())
    const result = await transcribe({
      model: ORDER_TRANSCRIBE_MODEL,
      audio,
    })
    const texto = result.text.trim()
    if (!texto) return Response.json({ error: SIN_DICTADO, codigo: "sin-dictado" }, { status: 501 })
    return Response.json({ texto })
  } catch (error) {
    console.error("Transcribe error:", error instanceof Error ? error.message : "unknown")
    if (isGatewayAuthOrCreditError(error)) {
      return Response.json({ error: GATEWAY_UNAVAILABLE, codigo: "gateway" }, { status: 502 })
    }
    return Response.json({ error: SIN_DICTADO, codigo: "sin-dictado" }, { status: 501 })
  }
}
