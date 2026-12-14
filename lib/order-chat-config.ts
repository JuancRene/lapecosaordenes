/** Modelo de chat. Se cambia acá. Pasa por el AI Gateway (string provider/model). */
export const ORDER_CHAT_MODEL = "openai/gpt-4.1-mini"

/** Transcripción de respaldo cuando el navegador no tiene dictado. También por el gateway. */
export const ORDER_TRANSCRIBE_MODEL = "openai/whisper-1"

export const ORDER_CHAT_MAX_CHARS = 2000
export const ORDER_CHAT_MAX_MESSAGES = 12
export const ORDER_AUDIO_MAX_BYTES = 1_500_000

export const GATEWAY_UNAVAILABLE =
  "La IA no está disponible: falta habilitar el AI Gateway o crédito en Vercel"

export function onVercel(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV)
}

/** En Vercel el token OIDC llega en el request, no en process.env. */
export function aiGatewayConfigured(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY) || onVercel()
}

export function isGatewayAuthOrCreditError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return /oidc|unauthor|credit|payment|forbidden/i.test(String(error))
  }
  const record = error as { name?: string; message?: string; statusCode?: number; cause?: unknown }
  if (record.statusCode === 401 || record.statusCode === 402 || record.statusCode === 403) return true
  const text = `${record.name || ""} ${record.message || ""}`
  if (/oidc|unauthor|authentication|forbidden|credit|payment|customer_verification|insufficient/i.test(text)) {
    return true
  }
  return record.cause ? isGatewayAuthOrCreditError(record.cause) : false
}

export async function ensureGatewayOidc(request?: Request): Promise<void> {
  if (process.env.AI_GATEWAY_API_KEY) return
  const fromHeader = request?.headers.get("x-vercel-oidc-token")
  if (fromHeader) {
    process.env.VERCEL_OIDC_TOKEN = fromHeader
    return
  }
  if (!onVercel()) return
  try {
    const { getVercelOidcToken } = await import("@vercel/oidc")
    const token = await getVercelOidcToken()
    if (token) process.env.VERCEL_OIDC_TOKEN = token
  } catch (error) {
    console.error(
      "No se pudo leer el token OIDC de Vercel:",
      error instanceof Error ? error.message : "error desconocido",
    )
  }
}
