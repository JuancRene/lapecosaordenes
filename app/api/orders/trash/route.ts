import { NextResponse } from "next/server"
import { getPedidosEliminados } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const orders = await getPedidosEliminados()
    return NextResponse.json(orders, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error fetching trashed orders:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al obtener la papelera" },
      { status: 500 },
    )
  }
}
