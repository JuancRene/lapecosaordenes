import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  const response = NextResponse.json({ ok: true })
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 })
  return response
}
