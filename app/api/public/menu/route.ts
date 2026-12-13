import { enforceApiAccess } from "@/lib/guard"
import { getPublicMenu } from "@/lib/online-store"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const menu = await getPublicMenu()
    return NextResponse.json(menu, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("Public menu error:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "No se pudo cargar el menú." }, { status: 500 })
  }
}
