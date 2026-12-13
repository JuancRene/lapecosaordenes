import { NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"
import { enforceApiAccess } from "@/lib/guard"
import { omitPin } from "@/lib/pin"

const sql = neon(process.env.DATABASE_URL!)

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    const employees = await sql`
      SELECT id_empleado as id, id_empleado, nombre, rol
      FROM empleados
      ORDER BY nombre ASC
    `

    return NextResponse.json(employees.map((employee) => omitPin(employee as Record<string, unknown>)))
  } catch (error) {
    console.error("Employees API error:", error)
    return NextResponse.json({ error: "Failed to fetch employees" }, { status: 500 })
  }
}
