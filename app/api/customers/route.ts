import { type NextRequest, NextResponse } from "next/server"
import { createOrUpdateCustomer, getAllCustomers } from "@/lib/database"
import { asClientTextTrimmed, normalizeClients, normalizeStoredNombre } from "@/lib/client-fields"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function POST(request: NextRequest) {
  try {
    const customerData = await request.json()

    console.log("[v0] Creating/updating customer with data:", {
      calle: customerData.calle,
      numero_calle: customerData.numero_calle,
      piso: customerData.piso,
      departamento: customerData.departamento,
      direccion: customerData.direccion,
    })

    const customer = await createOrUpdateCustomer({
      nombre: normalizeStoredNombre(customerData.nombre),
      apellido: asClientTextTrimmed(customerData.apellido),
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

export async function GET() {
  try {
    const customers = normalizeClients(await getAllCustomers())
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
