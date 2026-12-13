import { type NextRequest, NextResponse } from "next/server"
import { updateEmployee, deleteEmployee } from "@/lib/database"
import { enforceApiAccess } from "@/lib/guard"
import { isValidPin, omitPin, PIN_LENGTH } from "@/lib/pin"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const { nombre, pin, rol } = await request.json()
    const employeeId = Number.parseInt((await params).id)
    const nextPin = typeof pin === "string" ? pin.trim() : ""

    if (!nombre) {
      return NextResponse.json({ error: "El nombre es requerido" }, { status: 400 })
    }

    if (nextPin && !isValidPin(nextPin)) {
      return NextResponse.json({ error: `El PIN debe tener ${PIN_LENGTH} dígitos` }, { status: 400 })
    }

    const employee = await updateEmployee(employeeId, nombre, nextPin || null, rol || "tomador_pedidos")
    return NextResponse.json(omitPin(employee as unknown as Record<string, unknown>))
  } catch (error) {
    console.error("Error updating employee:", error)
    const errorMessage = error instanceof Error ? error.message : "Error updating employee"
    if (errorMessage.includes('duplicate key value violates unique constraint "empleados_pin_key"')) {
      return NextResponse.json({ error: "Ese PIN ya está en uso" }, { status: 400 })
    }
    return NextResponse.json({ error: "Error updating employee" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const employeeId = Number.parseInt((await params).id)
    await deleteEmployee(employeeId)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting employee:", error)
    return NextResponse.json({ error: "Error deleting employee" }, { status: 500 })
  }
}
