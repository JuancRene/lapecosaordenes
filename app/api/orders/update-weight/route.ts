import { type NextRequest, NextResponse } from "next/server"
import { calculatePedidoTotal, getDatabase } from "@/lib/database"
import { ensureOrderSafetySchema } from "@/lib/order-safety"

export async function POST(request: NextRequest) {
  let body
  try {
    body = await request.json()
  } catch (parseError) {
    console.error("Error parsing request body:", parseError)
    return NextResponse.json({ error: "JSON inválido en el cuerpo de la solicitud" }, { status: 400 })
  }

  const { id_detalle, cantidad, precio, peso_real, subtotal } = body

  console.log("[v0 DEBUG] Datos recibidos en API:", { id_detalle, cantidad, precio, peso_real, subtotal })

  if (!id_detalle || cantidad === undefined || precio == null || precio === "") {
    console.error("Missing required data:", { id_detalle, cantidad, precio })
    return NextResponse.json({ error: "Faltan datos requeridos" }, { status: 400 })
  }

  let db
  try {
    db = getDatabase()
  } catch (dbError) {
    console.error("Error getting database connection:", dbError)
    return NextResponse.json({ error: "Error de conexión a la base de datos" }, { status: 500 })
  }

  try {
    const subtotalAmount = subtotal !== undefined ? subtotal : peso_real ? peso_real * precio : cantidad * precio

    console.log("[v0 DEBUG] Actualizando DB con:", {
      id_detalle,
      cantidad,
      precio,
      peso_real: peso_real || null,
      subtotal: subtotalAmount,
    })

    const updateResult = await db`
      UPDATE detalle_pedido 
      SET cantidad = ${cantidad}, 
          precio = ${precio},
          peso_real = ${peso_real == null || peso_real === "" ? null : peso_real},
          subtotal = ${subtotalAmount}
      WHERE id_detalle = ${id_detalle}
      RETURNING id_pedido, cantidad, subtotal
    `

    if (updateResult.length === 0) {
      console.error("No detalle found with id:", id_detalle)
      return NextResponse.json({ error: "Detalle de pedido no encontrado" }, { status: 404 })
    }

    console.log("[v0 DEBUG] DB actualizada, resultado:", updateResult[0])

    const id_pedido = updateResult[0].id_pedido

    await calculatePedidoTotal(id_pedido)

    try {
      await ensureOrderSafetySchema()
      await db`
        INSERT INTO auditoria_pedidos (id_pedido, accion, datos_despues, resumen)
        VALUES (
          ${id_pedido},
          'pesado',
          ${JSON.stringify({
            id_detalle,
            cantidad,
            precio,
            peso_real: peso_real ?? null,
            subtotal: subtotalAmount,
          })}::jsonb,
          ${`Peso actualizado en el detalle ${id_detalle}`}::text
        )
      `
    } catch (auditError) {
      console.error("No se pudo registrar la auditoría de pesado:", auditError)
    }

    const pedidoCompleto = await db`
      SELECT 
        p.*,
        e.nombre as empleado_nombre
      FROM pedidos p
      LEFT JOIN empleados e ON p.id_empleado = e.id_empleado
      WHERE p.id_pedido = ${id_pedido}
    `

    const detalles = await db`
      SELECT 
        dp.*,
        pr.nombre as producto_nombre,
        pr.tipo_precio
      FROM detalle_pedido dp
      JOIN productos pr ON dp.id_producto = pr.id_producto
      WHERE dp.id_pedido = ${id_pedido}
      ORDER BY dp.id_detalle
    `

    console.log("[v0 DEBUG] Pedido actualizado completo:", {
      pedido: pedidoCompleto[0],
      detalles: detalles,
    })

    return NextResponse.json({
      success: true,
      order: pedidoCompleto[0],
      details: detalles,
    })
  } catch (error) {
    console.error("Error updating weight:", error)
    console.error("Error details:", error instanceof Error ? error.message : "Unknown error")
    console.error("Error stack:", error instanceof Error ? error.stack : "No stack trace")

    return NextResponse.json(
      {
        error: "Error interno del servidor",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
