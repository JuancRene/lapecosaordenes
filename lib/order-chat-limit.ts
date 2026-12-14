const hits = new Map<string, number[]>()

export function allowChatHit(key: string, now: number, max = 20, windowMs = 10 * 60 * 1000): boolean {
  const recent = (hits.get(key) || []).filter((time) => now - time < windowMs)
  if (recent.length >= max) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}
