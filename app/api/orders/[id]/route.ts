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
    const orderId = Number.parseInt((await params).id, 10)
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const body = await request.json()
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
      fecha_envio,
      metodo_pago,
      observacoes,
      total,
      detalles,
      vendedor_numero,
      id_empleado_editor,
      nombre_empleado_editor,
      costo_envio,
      tomado_por_telefono,
      id_cliente,
    } = body

    const nombre = typeof nombre_cliente === "string" ? nombre_cliente.trim() : ""
    const apellido = typeof apellido_cliente === "string" ? apellido_cliente.trim() : ""
    const telefono = typeof telefono_cliente === "string" ? telefono_cliente.trim() : ""
    const calleValue = typeof calle === "string" ? calle.trim() : ""
    const numeroCalleValue = typeof numero_calle === "string" ? numero_calle.trim() : ""
    const pisoValue = typeof piso === "string" ? piso.trim() : ""
    const departamentoValue = typeof departamento === "string" ? departamento.trim() : ""
    const sellerNumberInput = vendedor_numero == null ? null : String(vendedor_numero).trim()
    const allowedStates = ["pendiente", "en cocina", "para retirar", "para enviar", "completado", "cancelado", "activo"]

    // El nombre es opcional; el teléfono sigue siendo obligatorio.
    if (nombre.length > 100 || !telefono || telefono.length > 40) {
      return NextResponse.json({ error: "El teléfono del cliente es obligatorio y el nombre (si se completa) debe ser válido." }, { status: 400 })
    }
    if (tipo_pedido !== "retiro" && tipo_pedido !== "envio") {
      return NextResponse.json({ error: "El tipo de pedido es inválido." }, { status: 400 })
    }
    if (typeof estado !== "string" || !allowedStates.includes(estado.toLowerCase())) {
      return NextResponse.json({ error: "El estado del pedido es inválido." }, { status: 400 })
    }
    if (sellerNumberInput !== null && (!/^\d+$/.test(sellerNumberInput) || !Number.isSafeInteger(Number(sellerNumberInput)))) {
      return NextResponse.json({ error: "El número de vendedor debe ser un entero igual o mayor a 0." }, { status: 400 })
    }
    if (!Array.isArray(detalles) || detalles.length === 0 || detalles.length > 250) {
      return NextResponse.json({ error: "El pedido debe incluir entre 1 y 250 productos." }, { status: 400 })
    }

    const editorId = id_empleado_editor == null || id_empleado_editor === "" ? null : Number(id_empleado_editor)
    if (editorId !== null && (!Number.isSafeInteger(editorId) || editorId < 0)) {
      return NextResponse.json({ error: "El número de empleado editor no es válido." }, { status: 400 })
    }

    const isValidDate = (value: unknown) =>
      value == null || value === "" || (typeof value === "string" && value.length <= 40 && !Number.isNaN(Date.parse(value)))
    if (!isValidDate(fecha_retiro) || !isValidDate(fecha_envio)) {
      return NextResponse.json({ error: "La fecha del pedido no es válida." }, { status: 400 })
    }
    if (tipo_pedido === "envio" && (!calleValue || !numeroCalleValue)) {
      return NextResponse.json({ error: "Para los pedidos con envío, la calle y el número son obligatorios." }, { status: 400 })
    }

    const normalizedDetails = detalles.map((item: any) => {
      const productId = Number(item.id_produto)
      const quantity = Number(item.quantidade)
      const price = item.preco == null || item.preco === "pendiente" ? null : Number(item.preco)
      const subtotal = item.subtotal == null ? null : Number(item.subtotal)
      const weight = item.peso_real == null ? null : Number(item.peso_real)
      const unit = item.unidade_venda || "unidad"

      if (!Number.isSafeInteger(productId) || productId <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
        throw new Error("Cada producto debe tener un identificador y una cantidad válidos.")
      }
      if (price !== null && (!Number.isFinite(price) || price < 0)) throw new Error("El precio de un producto no es válido.")
      if (subtotal !== null && (!Number.isFinite(subtotal) || subtotal < 0)) throw new Error("El subtotal de un producto no es válido.")
      if (weight !== null && (!Number.isFinite(weight) || weight < 0)) throw new Error("El peso de un producto no es válido.")
      if (!["kg", "unidad", "porcion"].includes(unit)) throw new Error("La unidad de venta no es válida.")

      return { productId, quantity, price, subtotal, weight, unit, observations: String(item.observacoes || "").slice(0, 2000) }
    })

    const deliveryCost = Number(costo_envio ?? 0)
    if (!Number.isFinite(deliveryCost) || deliveryCost < 0 || deliveryCost > 100000000) {
      return NextResponse.json({ error: "El costo de envío no es válido." }, { status: 400 })
    }
    const calculatedTotal = normalizedDetails.reduce((sum, item) => sum + (item.subtotal ?? 0), 0) + (tipo_pedido === "envio" ? deliveryCost : 0)
    if (!Number.isFinite(calculatedTotal) || calculatedTotal > 1000000000 || (total != null && !Number.isFinite(Number(total)))) {
      return NextResponse.json({ error: "El total del pedido no es válido." }, { status: 400 })
    }

    let requestedCustomerId: number | null = null
    if (id_cliente !== undefined && id_cliente !== null && id_cliente !== "") {
      const parsedCustomerId = typeof id_cliente === "number" ? id_cliente : Number(String(id_cliente).trim())
      if (!Number.isSafeInteger(parsedCustomerId) || parsedCustomerId <= 0) {
        return NextResponse.json({ error: "El cliente seleccionado no es válido." }, { status: 400 })
      }
      requestedCustomerId = parsedCustomerId
    }

    const sql = neon(process.env.DATABASE_URL!)
    const existingOrders = await sql`SELECT id_cliente, id_empleado, vendedor_numero FROM pedidos WHERE id_pedido = ${orderId} LIMIT 1`
    if (existingOrders.length === 0) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })

    const employeeId = existingOrders[0].id_empleado == null ? null : Number(existingOrders[0].id_empleado)
    const vendedor = sellerNumberInput ?? existingOrders[0].vendedor_numero ?? null
    if (employeeId !== null && (!Number.isSafeInteger(employeeId) || employeeId < 0)) {
      return NextResponse.json({ error: "El empleado asignado al pedido no es válido." }, { status: 400 })
    }

    if (employeeId !== null && employeeId > 0) {
      const employee = await sql`SELECT id_empleado FROM empleados WHERE id_empleado = ${employeeId} LIMIT 1`
      if (employee.length === 0) return NextResponse.json({ error: "El empleado asignado no existe." }, { status: 400 })
    }
    if (editorId !== null && editorId > 0) {
      const editor = await sql`SELECT id_empleado FROM empleados WHERE id_empleado = ${editorId} LIMIT 1`
      if (editor.length === 0) return NextResponse.json({ error: "El empleado editor no existe." }, { status: 400 })
    }

    const placeholderPhone = telefono === "0"
    const storedCustomerId = Number(existingOrders[0].id_cliente)
    const currentCustomerId =
      existingOrders[0].id_cliente == null || !Number.isSafeInteger(storedCustomerId) || storedCustomerId <= 0
        ? null
        : storedCustomerId
    let customerId: number | null = currentCustomerId
    // Un id_cliente distinto mueve el pedido a ese cliente. El UPDATE de clientes, si hace falta,
    // usa solo ese id: no se reescribe la ficha anterior ni se inserta un duplicado.
    // Editar al cliente ya vinculado, sin elegir otro, mantiene el comportamiento anterior.
    let reassignedCustomerId: number | null = null
    let switchedToExistingCustomer = false
    let preserveCustomerRecords = false
    if (requestedCustomerId !== null && requestedCustomerId !== currentCustomerId) {
      const selectedCustomer = await sql`SELECT id FROM clientes WHERE id = ${requestedCustomerId} LIMIT 1`
      if (selectedCustomer.length === 0) {
        return NextResponse.json({ error: "El cliente seleccionado no existe." }, { status: 400 })
      }
      customerId = Number(selectedCustomer[0].id)
      switchedToExistingCustomer = true
      const phoneOwner = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} AND id <> ${customerId} LIMIT 1`
      // El teléfono es de un tercero: no se reescribe ninguna ficha. El pedido queda en el cliente elegido.
      if (phoneOwner.length > 0) preserveCustomerRecords = true
    } else if (placeholderPhone) {
      // A placeholder phone is not a customer identifier. Detach this order from any legacy shared placeholder
      // customer instead of changing the customer record and thereby changing unrelated orders.
      customerId = null
    } else if (customerId) {
      const duplicatePhone = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} AND id <> ${customerId} LIMIT 1`
      if (duplicatePhone.length > 0) {
        customerId = duplicatePhone[0].id as number
        reassignedCustomerId = customerId
      }
    } else {
      const matchingCustomer = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} LIMIT 1`
      if (matchingCustomer.length > 0) {
        customerId = matchingCustomer[0].id
      } else {
        const fullAddress = [calleValue, numeroCalleValue, pisoValue, departamentoValue].filter(Boolean).join(" ")
        const newCustomer = await sql`
          INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
          VALUES (${nombre}, ${apellido || null}, ${telefono}, ${fullAddress}, ${calleValue || null}, ${numeroCalleValue || null}, ${pisoValue || null}, ${departamentoValue || null})
          RETURNING id
        `
        customerId = newCustomer[0].id
      }
    }

    const fullAddress = [calleValue, numeroCalleValue, pisoValue, departamentoValue].filter(Boolean).join(" ")
    const completedAt = estado.toLowerCase() === "completado" ? new Date().toISOString() : null
    const transactionQueries = [
      // El cliente anterior no entra en este UPDATE: customerId ya es el elegido o el que ya estaba vinculado.
      ...(placeholderPhone || reassignedCustomerId !== null || preserveCustomerRecords
        ? []
        : [
            sql`
        UPDATE clientes SET
          nombre = ${nombre}, apellido = ${apellido || null}, telefono = ${telefono},
          direccion = CASE WHEN ${tipo_pedido} = 'envio' THEN ${fullAddress} ELSE direccion END,
          calle = CASE WHEN ${tipo_pedido} = 'envio' THEN ${calleValue || null} ELSE calle END,
          numero_calle = CASE WHEN ${tipo_pedido} = 'envio' THEN ${numeroCalleValue || null} ELSE numero_calle END,
          piso = CASE WHEN ${tipo_pedido} = 'envio' THEN ${pisoValue || null} ELSE piso END,
          departamento = CASE WHEN ${tipo_pedido} = 'envio' THEN ${departamentoValue || null} ELSE departamento END,
          fecha_actualizacion = NOW()
        WHERE id = ${customerId}
      `,
          ]),
      sql`
        UPDATE pedidos SET
          id_cliente = ${customerId}, nombre_cliente = ${nombre}, apellido_cliente = ${apellido || null},
          telefono_cliente = ${telefono}, id_empleado = ${employeeId}, vendedor_numero = ${vendedor},
          tipo_pedido = ${tipo_pedido}, fecha_retiro = ${tipo_pedido === "retiro" ? fecha_retiro || null : null},
          fecha_envio = ${tipo_pedido === "envio" ? fecha_envio || null : null}, estado = ${estado},
          hora_completado = ${completedAt}, metodo_pago = ${metodo_pago || "efectivo"},
          observaciones = ${String(observacoes || "").slice(0, 5000)}, total = ${calculatedTotal},
          id_empleado_editor = ${editorId}, nombre_empleado_editor = ${nombre_empleado_editor || null},
          costo_envio = ${tipo_pedido === "envio" ? deliveryCost : 0}, tomado_por_telefono = ${Boolean(tomado_por_telefono)}
        WHERE id_pedido = ${orderId}
      `,
      sql`DELETE FROM detalle_pedido WHERE id_pedido = ${orderId}`,
      ...normalizedDetails.map((item) => sql`
        INSERT INTO detalle_pedido (
          id_pedido, id_producto, cantidad, precio, subtotal, observaciones, unidad_venta, peso_real, vendido_por_unidad
        ) VALUES (
          ${orderId}, ${item.productId}, ${item.quantity}, ${item.price}, ${item.subtotal}, ${item.observations},
          ${item.unit}, ${item.weight}, ${item.unit === "unidad"}
        )
      `),
    ]

    await sql.transaction(transactionQueries)
    const result = await getPedidoWithDetails(orderId)

    return NextResponse.json({
      success: true,
      message: `Pedido ${orderId} actualizado exitosamente`,
      cliente_reasignado: reassignedCustomerId !== null,
      cliente_cambiado: switchedToExistingCustomer,
      order: result?.order,
      details: result?.details,
    })
  } catch (error) {
    console.error("Error updating order:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al actualizar el pedido" },
      { status: error instanceof Error && error.message.includes("válid") ? 400 : 500 },
    )
  }
}
