import { enforceApiAccess } from "@/lib/guard"
import { NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const clientId = Number.parseInt((await params).id)
    const body = await request.json()
    const { nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento } = body

    const db = getDatabase()

    const existingClient = await db`
      SELECT id, nombre, apellido FROM clientes 
      WHERE telefono = ${telefono} AND id != ${clientId}
      LIMIT 1
    `

    if (existingClient.length > 0) {
      const cliente = existingClient[0]
      const nombreCompleto = cliente.apellido ? `${cliente.apellido}, ${cliente.nombre}` : cliente.nombre

      return NextResponse.json(
        {
          error: "duplicate_phone",
          message: `El teléfono ${telefono} ya está registrado para el cliente: ${nombreCompleto}`,
          existingClient: nombreCompleto,
        },
        { status: 409 },
      )
    }

    const direccionCompleta =
      calle && numero_calle ? [calle, numero_calle, piso, departamento].filter(Boolean).join(" ") : direccion

    await db`
      UPDATE clientes 
      SET 
        nombre = ${nombre},
        apellido = ${apellido || null},
        telefono = ${telefono},
        direccion = ${direccionCompleta},
        calle = ${calle || null},
        numero_calle = ${numero_calle || null},
        piso = ${piso || null},
        departamento = ${departamento || null},
        fecha_actualizacion = NOW()
      WHERE id = ${clientId}
    `

    return NextResponse.json(
      { success: true },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          Pragma: "no-cache",
          Expires: "0",
          "Surrogate-Control": "no-store",
        },
      },
    )
  } catch (error) {
    console.error("Error updating client:", error)
    return NextResponse.json({ error: "Error al actualizar cliente" }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const clientId = Number.parseInt((await params).id)

    const db = getDatabase()

    const clientData = await db`SELECT telefono FROM clientes WHERE id = ${clientId}`

    if (clientData.length > 0) {
      const telefono = clientData[0].telefono

      // Verificar si hay pedidos asociados a este teléfono

      const ordersCount = await db`
        SELECT COUNT(*) as count 
        FROM pedidos 
        WHERE telefono_cliente = ${telefono}
      `

      if (ordersCount[0].count > 0) {

        return NextResponse.json(
          {
            error: "client_has_orders",
            message: `No se puede eliminar el cliente porque tiene ${ordersCount[0].count} pedido(s) asociado(s)`,
          },
          { status: 400 },
        )
      }
    }

    // Eliminamos el cliente solo si no tiene pedidos

    await db`DELETE FROM clientes WHERE id = ${clientId}`

    return NextResponse.json(
      { success: true },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          Pragma: "no-cache",
          Expires: "0",
          "Surrogate-Control": "no-store",
        },
      },
    )
  } catch (error) {
    console.error("Error deleting client:", error)
    console.error("Error details:", error instanceof Error ? error.message : String(error))
    console.error("Error stack:", error instanceof Error ? error.stack : "No stack trace")
    return NextResponse.json({ error: "Error al eliminar cliente" }, { status: 500 })
  }
}
