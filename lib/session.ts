import { toPublicEmployee, type PublicEmployee } from "@/lib/pin"

export const SESSION_COOKIE = "la_pecosa_session"
export const SESSION_MAX_AGE_SECONDS = 18 * 60 * 60

export const SESSION_SECRET_HELP =
  "Falta SESSION_SECRET en el servidor. En Vercel: Project → Settings → Environment Variables → Add. Name: SESSION_SECRET. Value: una clave aleatoria de al menos 32 caracteres (en tu computadora: openssl rand -base64 32). Marcá Production, Preview y Development. Guardá y hacé Redeploy del último deployment."

export type SessionPayload = {
  id: number
  nombre: string
  rol: string
  exp: number
}

export function sessionConfigError(): string | null {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.trim().length < 16) return SESSION_SECRET_HELP
  return null
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/")
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4))
  const binary = atob(padded + pad)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function asBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}

let cachedKey: { secret: string; key: CryptoKey } | null = null

async function signingKey(): Promise<CryptoKey> {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.trim().length < 16) {
    throw new Error(SESSION_SECRET_HELP)
  }
  if (cachedKey && cachedKey.secret === secret) return cachedKey.key
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
  cachedKey = { secret, key }
  return key
}

export async function createSessionToken(employee: PublicEmployee): Promise<string> {
  const payload: SessionPayload = {
    id: employee.id,
    nombre: employee.nombre,
    rol: employee.rol,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  }
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), asBuffer(new TextEncoder().encode(body)))
  return `${body}.${bytesToBase64Url(new Uint8Array(signature))}`
}

export async function readSessionToken(token: string | null | undefined): Promise<SessionPayload | null> {
  if (!token || sessionConfigError()) return null
  const parts = token.split(".")
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await signingKey(),
      asBuffer(base64UrlToBytes(parts[1])),
      asBuffer(new TextEncoder().encode(parts[0])),
    )
    if (!valid) return null

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0]))) as Partial<SessionPayload>
    if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null
    if (typeof payload.id !== "number" || !Number.isFinite(payload.id)) return null
    if (typeof payload.nombre !== "string" || typeof payload.rol !== "string") return null
    return { id: payload.id, nombre: payload.nombre, rol: payload.rol, exp: payload.exp }
  } catch {
    return null
  }
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(";")) {
    const separator = part.indexOf("=")
    if (separator === -1) continue
    const key = part.slice(0, separator).trim()
    if (key !== name) continue
    const value = part.slice(separator + 1).trim()
    try {
      return decodeURIComponent(value)
    } catch {
      return value
    }
  }
  return null
}

export async function readSession(request: Request): Promise<SessionPayload | null> {
  return readSessionToken(readCookie(request.headers.get("cookie"), SESSION_COOKIE))
}

export function sessionToEmployee(session: SessionPayload): PublicEmployee {
  return toPublicEmployee({ id: session.id, nombre: session.nombre, rol: session.rol })
}
