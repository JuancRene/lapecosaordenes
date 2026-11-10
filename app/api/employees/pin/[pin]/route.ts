import { type NextRequest, NextResponse } from "next/server"
import { getEmpleadoByPin } from "@/lib/database"

export async function GET(request: NextRequest, { params }: { params: Promise<{ pin: string }> }) {
  try {
    const { pin } = await params

    if (!pin || pin.length !== 3) {
      return NextResponse.json({ error: "PIN debe tener 3 dígitos" }, { status: 400 })
    }

    const employee = await getEmpleadoByPin(pin)

    if (!employee) {
      return NextResponse.json({ error: "PIN no válido" }, { status: 404 })
    }

    return NextResponse.json(employee)
  } catch (error) {
    console.error("Error fetching employee:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
