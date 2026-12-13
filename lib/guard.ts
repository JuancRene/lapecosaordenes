import { NextResponse } from "next/server"
import { accessFor } from "@/lib/access-policy"
import { isAdminRole } from "@/lib/pin"
import { readSession, sessionConfigError } from "@/lib/session"

export async function enforceApiAccess(request: Request): Promise<NextResponse | null> {
  const pathname = new URL(request.url).pathname
  const access = accessFor(pathname, request.method)
  if (access === "public" || access === "cron") return null

  const configError = sessionConfigError()
  if (configError) {
    return NextResponse.json({ error: configError }, { status: 500 })
  }

  const session = await readSession(request)
  if (!session) {
    return NextResponse.json({ error: "Tenés que iniciar sesión" }, { status: 401 })
  }

  if (access === "admin" && !isAdminRole(session.rol)) {
    return NextResponse.json({ error: "Solo un administrador puede hacer esto" }, { status: 403 })
  }

  return null
}
