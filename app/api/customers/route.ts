import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { createOrUpdateCustomer, getAllCustomers } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function POST(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const customerData = await request.json()

    const customer = await createOrUpdateCustomer({
      nombre: customerData.nombre,
      apellido: customerData.apellido,
      telefono: customerData.telefono,
      direccion: customerData.direccion || "",
      calle: customerData.calle || null,
      numero_calle: customerData.numero_calle || customerData.direccion || null,
      piso: customerData.piso || null,
      departamento: customerData.departamento || null,
    })

    return NextResponse.json(customer, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error creating/updating customer:", error)
    return NextResponse.json({ error: "Error saving customer" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const customers = await getAllCustomers()
    return NextResponse.json(customers, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error fetching customers:", error)
    return NextResponse.json({ error: "Error fetching customers" }, { status: 500 })
  }
}
