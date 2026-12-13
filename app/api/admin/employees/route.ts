import { type NextRequest, NextResponse } from "next/server"
import { getEmployees, createEmployee } from "@/lib/database"
import { enforceApiAccess } from "@/lib/guard"
import { isValidPin, omitPin, PIN_LENGTH } from "@/lib/pin"

export async function GET(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const employees = await getEmployees()
    return NextResponse.json(employees.map((employee) => omitPin(employee as unknown as Record<string, unknown>)))
  } catch (error) {
    console.error("Error fetching employees:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error fetching employees"
    return NextResponse.json({ error: `Error fetching employees: ${errorMessage}` }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const { nombre, pin, rol } = await request.json()

    if (!nombre || !pin) {
      return NextResponse.json({ error: "Nombre y PIN son requeridos" }, { status: 400 })
    }

    if (!isValidPin(pin)) {
      return NextResponse.json({ error: `El PIN debe tener ${PIN_LENGTH} dígitos` }, { status: 400 })
    }

    const employee = await createEmployee(nombre, pin, rol || "tomador_pedidos")
    return NextResponse.json(omitPin(employee as unknown as Record<string, unknown>))
  } catch (error) {
    console.error("Error creating employee:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error creating employee"
    if (errorMessage.includes('duplicate key value violates unique constraint "empleados_pin_key"')) {
      return NextResponse.json({ error: "Ese PIN ya está en uso" }, { status: 400 })
    }
    return NextResponse.json({ error: `Error creating employee: ${errorMessage}` }, { status: 500 })
  }
}
