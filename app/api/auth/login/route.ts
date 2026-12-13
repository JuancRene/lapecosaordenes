import { NextResponse, type NextRequest } from "next/server"
import { getEmpleadoByPin } from "@/lib/database"
import { enforceApiAccess } from "@/lib/guard"
import { clearPinFailures, clientIp, lockoutMessage, pinLockStatus, recordPinFailure } from "@/lib/pin-attempts"
import { isValidPin, PIN_LENGTH, toPublicEmployee } from "@/lib/pin"
import { createSessionToken, SESSION_COOKIE, sessionConfigError, sessionCookieOptions } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const configError = sessionConfigError()
  if (configError) return NextResponse.json({ error: configError }, { status: 500 })

  const ip = clientIp(request)

  try {
    const lock = await pinLockStatus(ip)
    if (lock.locked) {
      return NextResponse.json(
        { error: lockoutMessage(lock.retryAfterSeconds) },
        { status: 429, headers: { "Retry-After": String(lock.retryAfterSeconds) } },
      )
    }

    const body = await request.json().catch(() => ({}))
    const pin = typeof body.pin === "string" ? body.pin.trim() : ""

    if (!isValidPin(pin)) {
      return NextResponse.json({ error: `El PIN debe tener ${PIN_LENGTH} dígitos` }, { status: 400 })
    }

    const employee = await getEmpleadoByPin(pin)
    if (!employee) {
      const failure = await recordPinFailure(ip)
      return NextResponse.json(
        { error: failure.locked ? lockoutMessage(failure.retryAfterSeconds) : "PIN incorrecto" },
        {
          status: failure.locked ? 429 : 400,
          headers: failure.locked ? { "Retry-After": String(failure.retryAfterSeconds) } : undefined,
        },
      )
    }

    await clearPinFailures(ip)
    const publicEmployee = toPublicEmployee(employee)
    const token = await createSessionToken(publicEmployee)
    const response = NextResponse.json({ employee: publicEmployee })
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions())
    return response
  } catch (error) {
    console.error("Error en login:", error)
    return NextResponse.json({ error: "No se pudo verificar el PIN" }, { status: 500 })
  }
}
