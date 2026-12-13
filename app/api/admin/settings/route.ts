import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL!)

// GET - Obtener todas las configuraciones
export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const settings = await sql`
      SELECT clave, valor, descripcion, fecha_actualizacion
      FROM configuracion
      ORDER BY clave
    `

    return NextResponse.json(settings, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Error fetching settings:", error)
    return NextResponse.json({ error: "Error al obtener configuraciones" }, { status: 500 })
  }
}

// PUT - Actualizar una configuración
export async function PUT(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const { clave, valor } = await request.json()

    if (!clave || valor === undefined) {
      return NextResponse.json({ error: "Clave y valor son requeridos" }, { status: 400 })
    }

    const result = await sql`
      UPDATE configuracion
      SET valor = ${valor}, fecha_actualizacion = NOW()
      WHERE clave = ${clave}
      RETURNING clave, valor, descripcion, fecha_actualizacion
    `

    if (result.length === 0) {
      return NextResponse.json({ error: "Configuración no encontrada" }, { status: 404 })
    }

    return NextResponse.json({ success: true, setting: result[0] })
  } catch (error) {
    console.error("Error updating setting:", error)
    return NextResponse.json({ error: "Error al actualizar configuración" }, { status: 500 })
  }
}
