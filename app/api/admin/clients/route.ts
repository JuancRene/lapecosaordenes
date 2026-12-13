import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const db = getDatabase()
    const clients = await db`
      SELECT * FROM clientes 
      ORDER BY nombre ASC
    `
    return NextResponse.json(clients, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error fetching clients:", error)
    return NextResponse.json({ error: "Error al cargar clientes" }, { status: 500 })
  }
}
