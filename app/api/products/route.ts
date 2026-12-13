import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getProductos } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

async function fetchWithRetry<T>(fn: () => Promise<T>, retries = 3, delay = 1000): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)

    if (retries > 0 && (errorMessage.includes("rate limit") || errorMessage.includes("Too Many"))) {

      await new Promise((resolve) => setTimeout(resolve, delay))
      return fetchWithRetry(fn, retries - 1, delay * 2)
    }

    throw error
  }
}

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const productos = await fetchWithRetry(() => getProductos())

    return NextResponse.json(productos, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error fetching products:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"

    return NextResponse.json(
      { error: "Error al cargar productos", details: errorMessage },
      { status: errorMessage.includes("rate limit") || errorMessage.includes("Too Many") ? 429 : 500 },
    )
  }
}
