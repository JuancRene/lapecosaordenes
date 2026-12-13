import { enforceApiAccess } from "@/lib/guard"
import { type NextRequest, NextResponse } from "next/server"
import { deletePedido, updatePedidoEstado, getPedidoWithDetails } from "@/lib/database"
import { rowsOf } from "@/lib/db-errors"
import { optionalFinite, parsePositiveInt } from "@/lib/numbers"
import { neon } from "@neondatabase/serverless"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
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
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const orderId = Number.parseInt((await params).id)

    if (isNaN(orderId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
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
  const denied = await enforceApiAccess(request)
  if (denied) return denied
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
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  try {
    const orderId = parsePositiveInt((await params).id)
    if (orderId == null) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const body = await request.json()
    const {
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
      observacoes,
      total,
      detalles,
      id_empleado_editor,
      nombre_empleado_editor,
      costo_envio,
      tomado_por_telefono,
    } = body

    if (!Array.isArray(detalles)) {
      return NextResponse.json(
        { error: "Faltan los productos del pedido. No se modificó nada." },
        { status: 400 },
      )
    }

    const totalValue = optionalFinite(total)
    if (totalValue === undefined) {
      return NextResponse.json(
        { error: "El total del pedido no es un número válido. No se modificó nada." },
        { status: 400 },
      )
    }

    const editorId =
      id_empleado_editor == null || id_empleado_editor === "" ? null : parsePositiveInt(id_empleado_editor)
    if (id_empleado_editor != null && id_empleado_editor !== "" && editorId == null) {
      return NextResponse.json(
        { error: "El empleado que edita el pedido no es válido. No se modificó nada." },
        { status: 400 },
      )
    }

    const costoEnvio = optionalFinite(costo_envio)
    if (costoEnvio === undefined) {
      return NextResponse.json(
        { error: "El costo de envío no es un número válido. No se modificó nada." },
        { status: 400 },
      )
    }

    const lineas: Array<{
      productId: number
      cantidad: number | null
      precio: number | null
      subtotal: number | null
      pesoReal: number | null
      unidad: string
      vendidoPorUnidad: boolean
      observaciones: string
    }> = []
    for (const item of detalles) {
      const productId = parsePositiveInt(item?.id_produto ?? item?.id_producto)
      if (productId == null) {
        return NextResponse.json(
          { error: "Hay un producto del pedido sin un ID válido. No se modificó nada." },
          { status: 400 },
        )
      }

      const cantidad = optionalFinite(item?.quantidade ?? item?.cantidad)
      const precio = optionalFinite(item?.preco ?? item?.precio)
      const subtotal = optionalFinite(item?.subtotal)
      const pesoReal = optionalFinite(item?.peso_real)
      if (cantidad === undefined || precio === undefined || subtotal === undefined || pesoReal === undefined) {
        return NextResponse.json(
          { error: "Hay una cantidad o un precio inválido en el pedido. No se modificó nada." },
          { status: 400 },
        )
      }

      const unidad = String(item?.unidade_venda ?? item?.unidad_venta ?? "unidad")
      const vendidoPorUnidad =
        typeof item?.vendido_por_unidad === "boolean" ? item.vendido_por_unidad : unidad === "unidad"

      lineas.push({
        productId,
        cantidad,
        precio,
        subtotal,
        pesoReal,
        unidad,
        vendidoPorUnidad,
        observaciones: String(item?.observacoes ?? item?.observaciones ?? ""),
      })
    }

    const sql = neon(process.env.DATABASE_URL!)
    const existing = await sql`SELECT id_pedido FROM pedidos WHERE id_pedido = ${orderId}`
    if (rowsOf(existing).length === 0) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    }

    const notas = observaciones ?? observacoes ?? ""
    const queries = [
      sql`
        UPDATE pedidos
        SET
          nombre_cliente = ${nombre_cliente},
          apellido_cliente = ${apellido_cliente || null},
          telefono_cliente = ${telefono_cliente},
          tipo_pedido = ${tipo_pedido},
          fecha_retiro = ${fecha_retiro || null},
          metodo_pago = ${metodo_pago || "efectivo"},
          observaciones = ${notas || ""},
          total = ${totalValue},
          id_empleado_editor = ${editorId},
          nombre_empleado_editor = ${nombre_empleado_editor || null},
          costo_envio = ${costoEnvio ?? 0},
          tomado_por_telefono = ${tomado_por_telefono || false}
        WHERE id_pedido = ${orderId}
      `,
    ]

    if (telefono_cliente && (calle || numero_calle || piso || departamento)) {
      queries.push(sql`
        UPDATE clientes
        SET
          calle = ${calle || null},
          numero_calle = ${numero_calle || null},
          piso = ${piso || null},
          departamento = ${departamento || null},
          direccion = ${calle && numero_calle ? `${calle} ${numero_calle}${departamento ? " " + departamento : ""}` : null},
          fecha_actualizacion = NOW()
        WHERE telefono = ${telefono_cliente}
      `)
    }

    queries.push(sql`DELETE FROM detalle_pedido WHERE id_pedido = ${orderId}`)
    for (const item of lineas) {
      queries.push(sql`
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
          ${item.productId},
          ${item.cantidad},
          ${item.precio},
          ${item.subtotal},
          ${item.observaciones},
          ${item.unidad},
          ${item.pesoReal},
          ${item.vendidoPorUnidad}
        )
      `)
    }

    await sql.transaction(queries)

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
