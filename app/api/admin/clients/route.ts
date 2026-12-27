import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"
import { withDbRetry } from "@/lib/db-retry"
import { normalizeClients } from "@/lib/client-fields"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET() {
  try {
    const db = getDatabase()
    const clients = await withDbRetry(
      () => db`
      SELECT * FROM clientes 
      ORDER BY nombre ASC
    `,
    )
    return NextResponse.json(normalizeClients(clients), {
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
