import { enforceApiAccess } from "@/lib/guard"
import { parseNonNegativePrice } from "@/lib/numbers"
import { parseOnlineHours, serviceYear } from "@/lib/online-hours"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"
import { NextResponse } from "next/server"
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL!)

// GET - Obtener todas las configuraciones
export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    await ensureOnlineOrdersSchema()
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

    await ensureOnlineOrdersSchema()

    let stored = typeof valor === "string" ? valor : JSON.stringify(valor)
    let descripcion = "Configuración del sistema"

    if (clave === "pedidos_online") {
      if (valor !== true && valor !== false && valor !== "true" && valor !== "false") {
        return NextResponse.json({ error: "Indicá si los pedidos online están activos." }, { status: 400 })
      }
      stored = valor === true || valor === "true" ? "true" : "false"
      descripcion = "Activa o pausa los pedidos que hace el cliente desde la web"
    } else if (clave === "costo_envio") {
      const costo = parseNonNegativePrice(valor)
      if (costo == null) {
        return NextResponse.json({ error: "El costo de envío tiene que ser un número de cero o más." }, { status: 400 })
      }
      stored = String(costo)
      descripcion = "Costo de envío"
    } else if (clave === "horarios_online") {
      const parsed = parseOnlineHours(valor, serviceYear())
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
      stored = JSON.stringify(parsed.hours)
      descripcion = "Días y turnos habilitados para pedir online"
    }

    const result = await sql`
      UPDATE configuracion
      SET valor = ${stored}, fecha_actualizacion = NOW()
      WHERE clave = ${clave}
      RETURNING clave, valor, descripcion, fecha_actualizacion
    `

    if (result.length === 0) {
      if (clave !== "pedidos_online" && clave !== "horarios_online" && clave !== "costo_envio") {
        return NextResponse.json({ error: "Configuración no encontrada" }, { status: 404 })
      }
      const inserted = await sql`
        INSERT INTO configuracion (clave, valor, descripcion, fecha_actualizacion)
        VALUES (${clave}, ${stored}, ${descripcion}, NOW())
        RETURNING clave, valor, descripcion, fecha_actualizacion
      `
      return NextResponse.json({ success: true, setting: inserted[0] })
    }

    return NextResponse.json({ success: true, setting: result[0] })
  } catch (error) {
    console.error("Error updating setting:", error)
    return NextResponse.json({ error: "Error al actualizar configuración" }, { status: 500 })
  }
}
