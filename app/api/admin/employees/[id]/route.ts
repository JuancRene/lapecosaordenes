import { type NextRequest, NextResponse } from "next/server"
import { updateEmployee, deleteEmployee } from "@/lib/database"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { nombre, pin, rol } = await request.json()
    const employeeId = Number.parseInt((await params).id)

    if (!nombre || !pin) {
      return NextResponse.json({ error: "Nombre y PIN son requeridos" }, { status: 400 })
    }

    if (pin.length !== 3 || !/^\d{3}$/.test(pin)) {
      return NextResponse.json({ error: "PIN debe ser de 3 dígitos" }, { status: 400 })
    }

    const employee = await updateEmployee(employeeId, nombre, pin, rol || "tomador_pedidos")
    return NextResponse.json(employee)
  } catch (error) {
    console.error("Error updating employee:", error)
    return NextResponse.json({ error: "Error updating employee" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const employeeId = Number.parseInt((await params).id)
    console.log(`[v0] DELETE API called for employee ID: ${employeeId}`)
    await deleteEmployee(employeeId)
    console.log(`[v0] Employee ${employeeId} deleted successfully`)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting employee:", error)
    return NextResponse.json({ error: "Error deleting employee" }, { status: 500 })
  }
}
