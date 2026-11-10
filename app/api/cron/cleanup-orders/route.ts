import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  try {
    // Call the cleanup endpoint
    const cleanupResponse = await fetch(
      `${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/orders/cleanup`,
      { method: "POST" }
    )

    const result = await cleanupResponse.json()

    return NextResponse.json({
      success: true,
      ...result,
    })
  } catch (error) {
    console.error("Error in cron cleanup:", error)
    return NextResponse.json(
      { error: "Error en limpieza programada" },
      { status: 500 }
    )
  }
}
