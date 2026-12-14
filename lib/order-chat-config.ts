/** Modelo de chat. Se cambia acá. Pasa por el AI Gateway (string provider/model). */
export const ORDER_CHAT_MODEL = "openai/gpt-4o-mini"

/** Transcripción de respaldo cuando el navegador no tiene dictado. También por el gateway. */
export const ORDER_TRANSCRIBE_MODEL = "openai/whisper-1"

export const ORDER_CHAT_MAX_CHARS = 2000
export const ORDER_CHAT_MAX_MESSAGES = 12
export const ORDER_AUDIO_MAX_BYTES = 1_500_000

export function aiGatewayConfigured(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN)
}
