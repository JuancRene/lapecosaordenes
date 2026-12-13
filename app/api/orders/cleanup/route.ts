import { NextResponse, type NextRequest } from "next/server"
import { runOrderCleanup } from "@/lib/cleanup-orders"
import { enforceApiAccess } from "@/lib/guard"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const result = await runOrderCleanup()
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("Error en limpieza automática:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error en limpieza automática" },
      { status: 500 },
    )
  }
}

export async function GET(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  return POST(request)
}
