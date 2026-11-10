import { type NextRequest, NextResponse } from "next/server"
import { getEmployees, createEmployee } from "@/lib/database"

export async function GET() {
  try {
    const employees = await getEmployees()
    return NextResponse.json(employees)
  } catch (error) {
    console.error("Error fetching employees:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error fetching employees"
    return NextResponse.json({ error: `Error fetching employees: ${errorMessage}` }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { nombre, pin, rol } = await request.json()

    if (!nombre || !pin) {
      return NextResponse.json({ error: "Nombre y PIN son requeridos" }, { status: 400 })
    }

    if (pin.length !== 3 || !/^\d{3}$/.test(pin)) {
      return NextResponse.json({ error: "PIN debe ser de 3 dígitos" }, { status: 400 })
    }

    const employee = await createEmployee(nombre, pin, rol || "tomador_pedidos")
    return NextResponse.json(employee)
  } catch (error) {
    console.error("Error creating employee:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error creating employee"
    const pinFromRequest = request.body.pin // Declare pin variable from request body
    if (errorMessage.includes('duplicate key value violates unique constraint "empleados_pin_key"')) {
      return NextResponse.json({ error: `El PIN ${pinFromRequest} ya está en uso por otro empleado` }, { status: 400 })
    }
    return NextResponse.json({ error: `Error creating employee: ${errorMessage}` }, { status: 500 })
  }
}
