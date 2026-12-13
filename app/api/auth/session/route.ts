import { NextResponse, type NextRequest } from "next/server"
import { enforceApiAccess } from "@/lib/guard"
import { readSession, sessionToEmployee } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  const session = await readSession(request)
  if (!session) {
    return NextResponse.json({ error: "Tenés que iniciar sesión" }, { status: 401 })
  }

  return NextResponse.json({ employee: sessionToEmployee(session) })
}
