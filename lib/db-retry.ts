const TRANSIENT_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
])

const TRANSIENT_MESSAGE_MARKERS = ["fetch failed", "error connecting to database"]

const POSTGRES_SQLSTATE = /^[0-9A-Z]{5}$/

type ErrorLike = {
  message?: unknown
  code?: unknown
  sourceError?: unknown
  cause?: unknown
  errors?: unknown
}

function asErrorLike(value: unknown): ErrorLike | null {
  if (value == null || typeof value !== "object") return null
  return value as ErrorLike
}

function collectErrorChain(error: unknown, seen = new Set<unknown>()): ErrorLike[] {
  const node = asErrorLike(error)
  if (!node || seen.has(node)) return []
  seen.add(node)

  const chain: ErrorLike[] = [node]
  chain.push(...collectErrorChain(node.sourceError, seen))
  chain.push(...collectErrorChain(node.cause, seen))

  if (Array.isArray(node.errors)) {
    for (const nested of node.errors) {
      chain.push(...collectErrorChain(nested, seen))
    }
  }

  return chain
}

function codeOf(node: ErrorLike): string | null {
  if (typeof node.code === "string" && node.code.length > 0) return node.code
  if (typeof node.code === "number") return String(node.code)
  return null
}

function messageOf(node: ErrorLike): string {
  return typeof node.message === "string" ? node.message : ""
}

function isPostgresSqlState(code: string): boolean {
  return POSTGRES_SQLSTATE.test(code) && !TRANSIENT_CODES.has(code)
}

function hasSqlErrorSignal(chain: ErrorLike[]): boolean {
  for (const node of chain) {
    const code = codeOf(node)
    if (code && isPostgresSqlState(code)) return true

    const message = messageOf(node).toLowerCase()
    if (
      message.includes("duplicate key") ||
      message.includes("violates") ||
      message.includes("syntax error") ||
      /\b(23505|42p01|42p18)\b/i.test(message)
    ) {
      return true
    }
  }
  return false
}

function hasTransientSignal(chain: ErrorLike[]): boolean {
  for (const node of chain) {
    const code = codeOf(node)
    if (code && TRANSIENT_CODES.has(code)) return true

    const message = messageOf(node).toLowerCase()
    if (TRANSIENT_MESSAGE_MARKERS.some((marker) => message.includes(marker))) return true
  }
  return false
}

export function isTransientDbConnectionError(error: unknown): boolean {
  const chain = collectErrorChain(error)
  if (chain.length === 0) {
    if (typeof error === "string") {
      const message = error.toLowerCase()
      return TRANSIENT_MESSAGE_MARKERS.some((marker) => message.includes(marker))
    }
    return false
  }

  if (hasSqlErrorSignal(chain)) return false
  return hasTransientSignal(chain)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function withDbRetry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; delaysMs?: number[] } = {},
): Promise<T> {
  const retries = options.retries ?? 2
  const delaysMs = options.delaysMs ?? [300, 800]

  let attempt = 0
  while (true) {
    try {
      return await fn()
    } catch (error) {
      if (!isTransientDbConnectionError(error) || attempt >= retries) {
        throw error
      }

      const delay = delaysMs[attempt] ?? delaysMs[delaysMs.length - 1] ?? 0
      if (delay > 0) await sleep(delay)
      attempt += 1
    }
  }
}
