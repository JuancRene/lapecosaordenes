import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { isAdminPage, isStaffPage } from "@/lib/access-policy"
import { enforceApiAccess } from "@/lib/guard"
import { isAdminRole } from "@/lib/pin"
import { readSession, sessionConfigError } from "@/lib/session"

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isAdminPage(pathname)) {
    if (sessionConfigError()) return NextResponse.redirect(new URL("/", request.url))
    const session = await readSession(request)
    if (!session || !isAdminRole(session.rol)) return NextResponse.redirect(new URL("/", request.url))
    return NextResponse.next()
  }

  if (isStaffPage(pathname)) {
    if (sessionConfigError()) {
      return NextResponse.redirect(new URL("/", request.url))
    }
    const session = await readSession(request)
    if (!session) return NextResponse.redirect(new URL("/", request.url))
    return NextResponse.next()
  }

  if (!pathname.startsWith("/api/")) return NextResponse.next()

  const denied = await enforceApiAccess(request)
  if (denied) return denied
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}
