import { NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL!)

export async function GET() {
  try {
    const employees = await sql`
      SELECT id_empleado as id, nombre, pin 
      FROM empleados 
      ORDER BY nombre ASC
    `

    return NextResponse.json(employees)
  } catch (error) {
    console.error("Employees API error:", error)
    return NextResponse.json({ error: "Failed to fetch employees" }, { status: 500 })
  }
}
