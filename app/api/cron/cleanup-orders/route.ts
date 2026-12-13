import { NextResponse, type NextRequest } from "next/server"
import { cronAuthFailure } from "@/lib/cron-auth"
import { runOrderCleanup } from "@/lib/cleanup-orders"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const failure = cronAuthFailure(request)
  if (failure) return NextResponse.json({ error: failure.error }, { status: failure.status })

  try {
    const result = await runOrderCleanup()
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("Error en cron cleanup:", error)
    return NextResponse.json({ error: "Error en limpieza programada" }, { status: 500 })
  }
}
