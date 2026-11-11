import { type NextRequest, NextResponse } from "next/server"
import { deletePedido, updatePedidoEstado, getPedidoWithDetails } from "@/lib/database"
import { neon } from "@neondatabase/serverless"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id)

    if (isNaN(orderId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const result = await getPedidoWithDetails(orderId)

    if (!result) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    }

    return NextResponse.json({
      order: result.order,
      details: result.details,
    })
  } catch (error) {
    console.error(`Error fetching order:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al obtener el pedido" },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id)

    if (isNaN(orderId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const { adminPin } = body

    if (!adminPin) {
      return NextResponse.json({ error: "Se requiere PIN de administrador para eliminar pedidos" }, { status: 403 })
    }

    await deletePedido(orderId)

    return NextResponse.json({
      success: true,
      message: `Pedido ${orderId} eliminado correctamente`,
    })
  } catch (error) {
    console.error(`Error deleting order:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al eliminar el pedido" },
      { status: 500 },
    )
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id)

    if (isNaN(orderId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const body = await request.json()
    const { estado } = body

    await updatePedidoEstado(orderId, estado)

    return NextResponse.json({
      success: true,
      message: `Pedido ${orderId} actualizado a ${estado}`,
    })
  } catch (error) {
    console.error(`Error updating order:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al actualizar el pedido" },
      { status: 500 },
    )
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const orderId = Number.parseInt((await params).id)
    const body = await request.json()

    console.log("[v0] PUT order - orderId:", orderId)
    console.log("[v0] PUT order - id_empleado_editor received:", body.id_empleado_editor)
    console.log("[v0] PUT order - nombre_empleado_editor received:", body.nombre_empleado_editor)

    const {
      estado,
      nombre_cliente,
      apellido_cliente,
      telefono_cliente,
      calle,
      numero_calle,
      piso,
      departamento,
      tipo_pedido,
      fecha_retiro,
      metodo_pago,
      observaciones,
      total,
      detalles,
      id_empleado_editor,
      nombre_empleado_editor,
      costo_envio,
      tomado_por_telefono,
    } = body

    const sql = neon(process.env.DATABASE_URL!)

    console.log("[v0] About to UPDATE with id_empleado_editor:", id_empleado_editor, "nombre:", nombre_empleado_editor)

    await sql`
      UPDATE pedidos
      SET 
        nombre_cliente = ${nombre_cliente},
        apellido_cliente = ${apellido_cliente || null},
        telefono_cliente = ${telefono_cliente},
        tipo_pedido = ${tipo_pedido},
        fecha_retiro = ${fecha_retiro || null},
        metodo_pago = ${metodo_pago || "efectivo"},
        observaciones = ${observaciones || ""},
        total = ${total},
        id_empleado_editor = ${id_empleado_editor || null},
        nombre_empleado_editor = ${nombre_empleado_editor || null},
        costo_envio = ${costo_envio || 0},
        tomado_por_telefono = ${tomado_por_telefono || false}
      WHERE id_pedido = ${orderId}
    `

    const verificacion =
      await sql`SELECT id_empleado, id_empleado_editor, nombre_empleado_editor FROM pedidos WHERE id_pedido = ${orderId}`
    console.log("[v0] After UPDATE - pedido data:", verificacion[0])

    if (telefono_cliente && (calle || numero_calle || piso || departamento)) {
      await sql`
        UPDATE clientes
        SET 
          calle = ${calle || null},
          numero_calle = ${numero_calle || null},
          piso = ${piso || null},
          departamento = ${departamento || null},
          direccion = ${calle && numero_calle ? `${calle} ${numero_calle}${departamento ? " " + departamento : ""}` : null},
          fecha_actualizacion = NOW()
        WHERE telefono = ${telefono_cliente}
      `
    }

    await sql`DELETE FROM detalle_pedido WHERE id_pedido = ${orderId}`

    for (const item of detalles) {
      if (!item.id_produto) {
        console.error("WARNING - id_produto is null/undefined for item:", item)
      }

      const vendidoPorUnidad = item.unidade_venda === "unidad"

      const precioValue = item.preco == null || item.preco === "pendiente" ? null : item.preco
      const subtotalValue = item.subtotal == null ? null : item.subtotal

      await sql`
        INSERT INTO detalle_pedido (
          id_pedido,
          id_producto,
          cantidad,
          precio,
          subtotal,
          observaciones,
          unidad_venta,
          peso_real,
          vendido_por_unidad
        ) VALUES (
          ${orderId},
          ${item.id_produto || null},
          ${item.quantidade || null},
          ${precioValue},
          ${subtotalValue},
          ${item.observacoes || ""},
          ${item.unidade_venda || "unidad"},
          ${item.peso_real || null},
          ${vendidoPorUnidad}
        )
      `
    }

    const result = await getPedidoWithDetails(orderId)

    return NextResponse.json({
      success: true,
      message: `Pedido ${orderId} actualizado exitosamente`,
      order: result?.order,
      details: result?.details,
    })
  } catch (error) {
    console.error(`Error updating order:`, error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al actualizar el pedido" },
      { status: 500 },
    )
  }
}
