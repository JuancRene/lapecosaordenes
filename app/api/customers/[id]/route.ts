import { type NextRequest, NextResponse } from "next/server"
import { updateCustomer, deleteCustomer, sql as getSql } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const customerData = await request.json()
    const customer = await updateCustomer(Number((await params).id), customerData)
    return NextResponse.json(customer, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
        "Surrogate-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Error updating customer:", error)
    return NextResponse.json({ error: "Error updating customer" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const customerId = Number((await params).id)
    const db = getSql()
    const orders = await db`
      SELECT COUNT(*)::int AS count
      FROM pedidos
      WHERE id_cliente = ${customerId}
         OR telefono_cliente = (SELECT telefono FROM clientes WHERE id = ${customerId})
    `
    if (Number(orders[0]?.count || 0) > 0) {
      return NextResponse.json(
        { error: "No se puede eliminar el cliente porque tiene pedidos asociados" },
        { status: 400 },
      )
    }
    await deleteCustomer(customerId)
    return NextResponse.json(
      { success: true },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          Pragma: "no-cache",
          Expires: "0",
          "Surrogate-Control": "no-store",
        },
      },
    )
  } catch (error) {
    console.error("Error deleting customer:", error)
    return NextResponse.json({ error: "Error deleting customer" }, { status: 500 })
  }
}
