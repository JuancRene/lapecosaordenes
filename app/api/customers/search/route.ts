import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { searchCustomers, searchCustomersByPhone, searchCustomersByName } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get("q")
    const type = searchParams.get("type") || "phone"

    if (!query) {
      return NextResponse.json([])
    }

    let customers
    if (type === "both") {
      customers = await searchCustomers(query)
    } else if (type === "phone") {
      customers = await searchCustomersByPhone(query)
    } else {
      customers = await searchCustomersByName(query)
    }

    return NextResponse.json(customers, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error searching customers:", error)

    if (error instanceof Error && error.message.includes('relation "clientes" does not exist')) {
      return NextResponse.json(
        {
          error: "Customers table not found. Please run the database setup scripts first.",
          details: "Run script: 04-create-customers-table.sql",
        },
        { status: 500 },
      )
    }

    return NextResponse.json(
      {
        error: "Error searching customers",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
