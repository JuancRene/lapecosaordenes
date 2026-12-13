import { type NextRequest, NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"
import { enforceApiAccess } from "@/lib/guard"
import { omitPin } from "@/lib/pin"

const sql = neon(process.env.DATABASE_URL!)

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const employeeId = (await params).id

    const result = await sql`
      SELECT id_empleado as id, id_empleado, nombre, rol
      FROM empleados
      WHERE id_empleado = ${employeeId}
    `

    if (result.length === 0) {
      return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 })
    }

    return NextResponse.json(omitPin(result[0] as Record<string, unknown>))
  } catch (error) {
    console.error("Error fetching employee:", error)
    return NextResponse.json({ error: "Error al obtener empleado" }, { status: 500 })
  }
}
