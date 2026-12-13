import { getDatabase } from "@/lib/database"
import {
  PIN_LOCKOUT_MS,
  PIN_MAX_FAILURES_GLOBAL,
  PIN_MAX_FAILURES_PER_IP,
  PIN_WINDOW_MS,
} from "@/lib/pin"

type Attempt = {
  fallos: number
  ventanaInicio: number
  bloqueadoHasta: number | null
}

const memory = new Map<string, Attempt>()
let mode: "unknown" | "db" | "memory" = "unknown"
let warned = false

function emptyAttempt(now: number): Attempt {
  return { fallos: 0, ventanaInicio: now, bloqueadoHasta: null }
}

function normalize(attempt: Attempt, now: number): Attempt {
  if (attempt.bloqueadoHasta && attempt.bloqueadoHasta > now) return attempt
  if (now - attempt.ventanaInicio > PIN_WINDOW_MS) return emptyAttempt(now)
  return { ...attempt, bloqueadoHasta: null }
}

async function usingDatabase(): Promise<boolean> {
  if (mode === "memory") return false
  if (mode === "db") return true
  try {
    const db = getDatabase()
    await db`
      CREATE TABLE IF NOT EXISTS pin_intentos (
        clave text PRIMARY KEY,
        fallos integer NOT NULL DEFAULT 0,
        ventana_inicio timestamptz NOT NULL DEFAULT NOW(),
        bloqueado_hasta timestamptz
      )
    `
    mode = "db"
    return true
  } catch (error) {
    mode = "memory"
    if (!warned) {
      warned = true
      console.error("No se pudo crear pin_intentos. El límite de intentos queda en la memoria de esta instancia.", error)
    }
    return false
  }
}

async function readAttempt(key: string, now: number): Promise<Attempt> {
  if (!(await usingDatabase())) {
    return normalize(memory.get(key) ?? emptyAttempt(now), now)
  }

  const db = getDatabase()
  const rows = (await db`
    SELECT fallos, ventana_inicio, bloqueado_hasta
    FROM pin_intentos
    WHERE clave = ${key}
  `) as unknown as Record<string, unknown>[]
  const row = rows[0]
  if (!row) return emptyAttempt(now)
  return normalize(
    {
      fallos: Number(row.fallos) || 0,
      ventanaInicio: new Date(row.ventana_inicio as string).getTime(),
      bloqueadoHasta: row.bloqueado_hasta ? new Date(row.bloqueado_hasta as string).getTime() : null,
    },
    now,
  )
}

async function writeAttempt(key: string, attempt: Attempt): Promise<void> {
  if (!(await usingDatabase())) {
    memory.set(key, attempt)
    return
  }

  const db = getDatabase()
  const locked = attempt.bloqueadoHasta ? new Date(attempt.bloqueadoHasta).toISOString() : null
  await db`
    INSERT INTO pin_intentos (clave, fallos, ventana_inicio, bloqueado_hasta)
    VALUES (${key}, ${attempt.fallos}, ${new Date(attempt.ventanaInicio).toISOString()}, ${locked})
    ON CONFLICT (clave) DO UPDATE SET
      fallos = EXCLUDED.fallos,
      ventana_inicio = EXCLUDED.ventana_inicio,
      bloqueado_hasta = EXCLUDED.bloqueado_hasta
  `
}

function retryAfterSeconds(attempt: Attempt, now: number): number {
  if (!attempt.bloqueadoHasta) return 0
  return Math.max(1, Math.ceil((attempt.bloqueadoHasta - now) / 1000))
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const ip = forwarded.split(",")[0]?.trim()
    if (ip) return ip
  }
  return request.headers.get("x-real-ip")?.trim() || "desconocida"
}

export async function pinLockStatus(ip: string): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const now = Date.now()
  const ipAttempt = await readAttempt(`ip:${ip}`, now)
  const globalAttempt = await readAttempt("global", now)
  const retry = Math.max(retryAfterSeconds(ipAttempt, now), retryAfterSeconds(globalAttempt, now))
  return { locked: retry > 0, retryAfterSeconds: retry }
}

export async function recordPinFailure(ip: string): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const now = Date.now()
  const ipKey = `ip:${ip}`
  const ipAttempt = normalize(await readAttempt(ipKey, now), now)
  const globalAttempt = normalize(await readAttempt("global", now), now)

  ipAttempt.fallos += 1
  globalAttempt.fallos += 1

  if (ipAttempt.fallos >= PIN_MAX_FAILURES_PER_IP) {
    ipAttempt.bloqueadoHasta = now + PIN_LOCKOUT_MS
  }
  if (globalAttempt.fallos >= PIN_MAX_FAILURES_GLOBAL) {
    globalAttempt.bloqueadoHasta = now + PIN_LOCKOUT_MS
  }

  await writeAttempt(ipKey, ipAttempt)
  await writeAttempt("global", globalAttempt)

  const retry = Math.max(retryAfterSeconds(ipAttempt, now), retryAfterSeconds(globalAttempt, now))
  return { locked: retry > 0, retryAfterSeconds: retry }
}

export async function clearPinFailures(ip: string): Promise<void> {
  const key = `ip:${ip}`
  if (!(await usingDatabase())) {
    memory.delete(key)
    return
  }
  const db = getDatabase()
  await db`DELETE FROM pin_intentos WHERE clave = ${key}`
}

export function lockoutMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60))
  return `Demasiados intentos fallidos. Esperá ${minutes} minuto${minutes === 1 ? "" : "s"} y probá de nuevo.`
}
