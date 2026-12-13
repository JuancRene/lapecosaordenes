export const CRON_SECRET_HELP =
  "Falta CRON_SECRET. En Vercel: Project → Settings → Environment Variables → Add. Name: CRON_SECRET. Value: una clave aleatoria larga. Marcá Production (y Preview si el cron corre ahí). Vercel Cron la envía sola como header Authorization: Bearer CRON_SECRET. Guardá y hacé Redeploy."

export function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  const length = Math.max(left.length, right.length)
  let diff = left.length === right.length ? 0 : 1
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0)
  }
  return diff === 0
}

export function cronAuthFailure(request: Request): { status: number; error: string } | null {
  const secret = process.env.CRON_SECRET
  if (!secret) return { status: 500, error: CRON_SECRET_HELP }

  const header = request.headers.get("authorization") ?? ""
  if (!safeEqual(header, `Bearer ${secret}`)) {
    return { status: 401, error: "No autorizado" }
  }

  return null
}
