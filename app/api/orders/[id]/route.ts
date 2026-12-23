import { type NextRequest, NextResponse } from "next/server"
import { deletePedido, updatePedidoEstado, getPedidoWithDetails } from "@/lib/database"
import { neon } from "@neondatabase/serverless"
import { isPlaceholderPhone, MIN_NEW_PHONE_DIGITS, phoneDigits, serviceDateError } from "@/lib/order-ids"
import { roundMoney, sqlNumber } from "@/lib/order-money"
import { normalizeOrderStatus } from "@/lib/order-status"
import { describeOrderEdit, ensureOrderSafetySchema } from "@/lib/order-safety"
import { normalizeStoredNombre } from "@/lib/client-fields"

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

    const removed = await deletePedido(orderId)
    if (!removed) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      message: `Pedido ${orderId} enviado a la papelera`,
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
    const estado = normalizeOrderStatus(body?.estado)
    if (!estado) {
      return NextResponse.json({ error: "El estado del pedido es inválido." }, { status: 400 })
    }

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

    const nombre = normalizeStoredNombre(nombre_cliente)
    const apellido = typeof apellido_cliente === "string" ? apellido_cliente.trim() : ""
    const rawTelefono = typeof telefono_cliente === "string" ? telefono_cliente.trim() : ""
    const placeholderPhone = isPlaceholderPhone(rawTelefono)
    const telefono = placeholderPhone ? "" : rawTelefono
    const calleValue = typeof calle === "string" ? calle.trim() : ""
    const numeroCalleValue = typeof numero_calle === "string" ? numero_calle.trim() : ""
    const pisoValue = typeof piso === "string" ? piso.trim() : ""
    const departamentoValue = typeof departamento === "string" ? departamento.trim() : ""
    const sellerNumberInput = vendedor_numero == null ? null : String(vendedor_numero).trim()
    const allowedStates = ["pendiente", "en cocina", "para retirar", "para enviar", "completado", "cancelado", "activo"]

    // El nombre y el teléfono son opcionales. Vacío o solo ceros se guarda como "".
    if (nombre.length > 100 || telefono.length > 40) {
      return NextResponse.json(
        { error: "El nombre (si se completa) no puede superar 100 caracteres y el teléfono no puede superar 40." },
        { status: 400 },
      )
    }
    if (tipo_pedido !== "retiro" && tipo_pedido !== "envio") {
      return NextResponse.json({ error: "El tipo de pedido es inválido." }, { status: 400 })
    }
    if (typeof estado === "string" && estado.trim() && !allowedStates.includes(estado.toLowerCase())) {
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

    const activeDate = tipo_pedido === "envio" ? fecha_envio : fecha_retiro
    const dateError = serviceDateError(activeDate, tipo_pedido === "envio" ? "envio" : "retiro")
    if (dateError) return NextResponse.json({ error: dateError }, { status: 400 })
    if (tipo_pedido === "envio" && (!calleValue || !numeroCalleValue)) {
      return NextResponse.json({ error: "Para los pedidos con envío, la calle y el número son obligatorios." }, { status: 400 })
    }

    const normalizedDetails = detalles.map((item: any) => {
      const productId = Number(item.id_produto)
      const quantity = Number(item.quantidade)
      const price = item.preco == null || item.preco === "pendiente" ? null : Number(item.preco)
      const subtotal = item.subtotal == null ? null : roundMoney(Number(item.subtotal))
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
    const hasPendingTotal = normalizedDetails.some((item) => item.subtotal == null)
    const calculatedTotal = normalizedDetails.reduce((sum, item) => sum + (item.subtotal ?? 0), 0) + (tipo_pedido === "envio" ? roundMoney(deliveryCost) : 0)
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

    await ensureOrderSafetySchema()
    const sql = neon(process.env.DATABASE_URL!)
    const existingOrders = await sql`
      SELECT id_cliente, id_empleado, vendedor_numero, estado, total, nombre_cliente, apellido_cliente,
             telefono_cliente, tipo_pedido, eliminado_en, xmin::text AS version
      FROM pedidos
      WHERE id_pedido = ${orderId}
      LIMIT 1
    `
    if (existingOrders.length === 0) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    if (existingOrders[0].eliminado_en) {
      return NextResponse.json(
        { error: "El pedido está en la papelera. Restauralo para volver a editarlo." },
        { status: 409 },
      )
    }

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

    const version = typeof body.version === "string" ? body.version.trim() : ""
    const enforceVersion = version.length > 0
    if (enforceVersion && existingOrders[0].version != null && String(existingOrders[0].version) !== version) {
      return NextResponse.json(
        { error: "El pedido fue modificado por otra persona. Recargá el pedido antes de volver a guardarlo." },
        { status: 409 },
      )
    }

    const storedCustomerId = Number(existingOrders[0].id_cliente)
    const currentCustomerId =
      existingOrders[0].id_cliente == null || !Number.isSafeInteger(storedCustomerId) || storedCustomerId <= 0
        ? null
        : storedCustomerId
    let customerId: number | null = currentCustomerId
    // Un id_cliente distinto mueve el pedido a ese cliente. El UPDATE de clientes, si hace falta,
    // usa solo ese id: no se reescribe la ficha anterior ni se inserta un duplicado.
    // Editar al cliente ya vinculado, sin elegir otro, mantiene el comportamiento anterior.
    // Un teléfono vacío o de solo ceros deja el pedido suelto: id_cliente null y ninguna ficha se toca.
    let reassignedCustomerId: number | null = null
    let switchedToExistingCustomer = false
    let preserveCustomerRecords = false
    let createdFreshCustomer = false

    if (!placeholderPhone && phoneDigits(telefono).length < MIN_NEW_PHONE_DIGITS) {
      const existingPhone = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} LIMIT 1`
      if (existingPhone.length === 0) {
        return NextResponse.json(
          { error: "El teléfono debe tener al menos 6 dígitos. Si el cliente ya existe, elegilo de la búsqueda." },
          { status: 400 },
        )
      }
    }

    if (placeholderPhone) {
      customerId = null
    } else if (requestedCustomerId !== null && requestedCustomerId !== currentCustomerId) {
      const selectedCustomer = await sql`SELECT id FROM clientes WHERE id = ${requestedCustomerId} LIMIT 1`
      if (selectedCustomer.length === 0) {
        return NextResponse.json({ error: "El cliente seleccionado no existe." }, { status: 400 })
      }
      customerId = Number(selectedCustomer[0].id)
      switchedToExistingCustomer = true
      const phoneOwner = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} AND id <> ${customerId} LIMIT 1`
      // El teléfono es de un tercero: no se reescribe ninguna ficha. El pedido queda en el cliente elegido.
      if (phoneOwner.length > 0) preserveCustomerRecords = true
    } else if (customerId) {
      const duplicatePhone = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} AND id <> ${customerId} LIMIT 1`
      if (duplicatePhone.length > 0) {
        customerId = duplicatePhone[0].id as number
        reassignedCustomerId = customerId
      } else {
        const currentCustomerRows = await sql`SELECT telefono FROM clientes WHERE id = ${customerId} LIMIT 1`
        const currentPhone =
          currentCustomerRows.length > 0 ? String(currentCustomerRows[0].telefono ?? "").trim() : null
        const isNewRealPhone = currentPhone !== null && currentPhone !== telefono
        if (isNewRealPhone) {
          const sharedOrders = await sql`
            SELECT 1 FROM pedidos otros
            WHERE otros.id_cliente = ${customerId} AND otros.id_pedido <> ${orderId}
            LIMIT 1
          `
          if (sharedOrders.length > 0) {
            // La ficha actual la usan otros pedidos: no se reescribe. Este pedido pasa a una ficha nueva.
            const newAddress = [calleValue, numeroCalleValue, pisoValue, departamentoValue].filter(Boolean).join(" ")
            const newCustomer = await sql`
              INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
              VALUES (
                ${nombre},
                ${apellido || null},
                ${telefono},
                ${newAddress || null},
                ${calleValue || null},
                ${numeroCalleValue || null},
                ${pisoValue || null},
                ${departamentoValue || null}
              )
              RETURNING id
            `
            const newCustomerId = Number(newCustomer[0]?.id)
            if (!Number.isSafeInteger(newCustomerId) || newCustomerId <= 0) {
              return NextResponse.json({ error: "No se pudo crear la ficha del cliente." }, { status: 500 })
            }
            customerId = newCustomerId
            createdFreshCustomer = true
          }
        }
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
    const storedEstado = typeof existingOrders[0].estado === "string" ? existingOrders[0].estado.trim() : ""
    const estadoActual = storedEstado || (typeof estado === "string" ? estado : "")
    if (!allowedStates.includes(estadoActual.toLowerCase())) {
      return NextResponse.json({ error: "El estado del pedido es inválido." }, { status: 400 })
    }
    const metodoPago = tipo_pedido === "envio" ? metodo_pago || "efectivo" : null
    const shouldUpdateCustomer =
      !placeholderPhone &&
      customerId !== null &&
      reassignedCustomerId === null &&
      !preserveCustomerRecords &&
      !createdFreshCustomer
    const productIds = normalizedDetails.map((item) => item.productId)
    const quantities = normalizedDetails.map((item) => String(item.quantity))
    const prices = normalizedDetails.map((item) => sqlNumber(item.price))
    const subtotals = normalizedDetails.map((item) => sqlNumber(item.subtotal))
    const detailNotes = normalizedDetails.map((item) => item.observations)
    const detailUnits = normalizedDetails.map((item) => item.unit)
    const detailWeights = normalizedDetails.map((item) => sqlNumber(item.weight))
    const previousDetails = await sql`
      SELECT id_producto, cantidad, subtotal
      FROM detalle_pedido
      WHERE id_pedido = ${orderId}
    `
    const storedTotal = existingOrders[0].total == null ? null : Number(existingOrders[0].total)
    const nextTotal = hasPendingTotal ? storedTotal : calculatedTotal
    const editResumen = describeOrderEdit(
      {
        nombre_cliente: existingOrders[0].nombre_cliente,
        apellido_cliente: existingOrders[0].apellido_cliente,
        telefono_cliente: existingOrders[0].telefono_cliente,
        total: storedTotal,
        estado: storedEstado,
        productos: previousDetails.length,
      },
      {
        nombre_cliente: nombre,
        apellido_cliente: apellido,
        telefono_cliente: telefono,
        total: nextTotal,
        estado: estadoActual,
        productos: normalizedDetails.length,
      },
    )
    const beforeJson = JSON.stringify({
      nombre_cliente: existingOrders[0].nombre_cliente ?? null,
      apellido_cliente: existingOrders[0].apellido_cliente ?? null,
      telefono_cliente: existingOrders[0].telefono_cliente ?? null,
      estado: storedEstado || null,
      total: storedTotal,
      tipo_pedido: existingOrders[0].tipo_pedido ?? null,
      productos: previousDetails.length,
    })
    const afterJson = JSON.stringify({
      nombre_cliente: nombre,
      apellido_cliente: apellido,
      telefono_cliente: telefono,
      estado: estadoActual,
      total: nextTotal,
      tipo_pedido,
      productos: normalizedDetails.length,
    })

    const transactionQueries = [
      // La ficha solo se toca si este pedido es el único que la usa. Así un cambio de nombre,
      // teléfono o dirección no altera los demás pedidos del mismo cliente.
      ...(shouldUpdateCustomer
        ? [
            sql`
        UPDATE clientes SET
          nombre = COALESCE(NULLIF(${nombre}::text, ''), clientes.nombre),
          apellido = COALESCE(NULLIF(${apellido}::text, ''), clientes.apellido),
          telefono = ${telefono}::text,
          direccion = CASE WHEN ${tipo_pedido}::text = 'envio' AND ${fullAddress}::text <> '' THEN ${fullAddress}::text ELSE direccion END,
          calle = CASE WHEN ${tipo_pedido}::text = 'envio' AND ${calleValue}::text <> '' THEN ${calleValue}::text ELSE calle END,
          numero_calle = CASE WHEN ${tipo_pedido}::text = 'envio' AND ${numeroCalleValue}::text <> '' THEN ${numeroCalleValue}::text ELSE numero_calle END,
          piso = CASE WHEN ${tipo_pedido}::text = 'envio' AND ${pisoValue}::text <> '' THEN ${pisoValue}::text ELSE piso END,
          departamento = CASE WHEN ${tipo_pedido}::text = 'envio' AND ${departamentoValue}::text <> '' THEN ${departamentoValue}::text ELSE departamento END,
          fecha_actualizacion = NOW()
        WHERE NOT EXISTS (
          SELECT 1 FROM pedidos otros
          WHERE otros.id_cliente = ${customerId}::int AND otros.id_pedido <> ${orderId}::int
        )
        AND id = ${customerId}::int
      `,
          ]
        : []),
      sql`
        WITH updated AS (
          UPDATE pedidos SET
            id_cliente = ${customerId}::int,
            nombre_cliente = COALESCE(NULLIF(${nombre}::text, ''), nombre_cliente),
            apellido_cliente = COALESCE(NULLIF(${apellido}::text, ''), apellido_cliente),
            telefono_cliente = ${telefono}::text,
            id_empleado = ${employeeId}::int,
            vendedor_numero = ${vendedor}::text,
            tipo_pedido = ${tipo_pedido}::text,
            fecha_retiro = ${tipo_pedido === "retiro" ? fecha_retiro || null : null}::timestamp,
            fecha_envio = ${tipo_pedido === "envio" ? fecha_envio || null : null}::timestamp,
            estado = ${estadoActual}::text,
            metodo_pago = ${metodoPago}::text,
            observaciones = ${String(observacoes || "").slice(0, 5000)}::text,
            total = CASE WHEN ${hasPendingTotal}::boolean THEN total ELSE ${calculatedTotal}::numeric END,
            id_empleado_editor = ${editorId}::int,
            nombre_empleado_editor = ${nombre_empleado_editor || null}::text,
            costo_envio = ${tipo_pedido === "envio" ? deliveryCost : 0}::numeric,
            tomado_por_telefono = ${Boolean(tomado_por_telefono)}::boolean
          WHERE id_pedido = ${orderId}::int
            AND eliminado_en IS NULL
            AND (${enforceVersion}::boolean = false OR xmin::text = ${version}::text)
          RETURNING id_pedido
        ),
        deleted AS (
          DELETE FROM detalle_pedido d
          USING updated u
          WHERE d.id_pedido = u.id_pedido
          RETURNING d.id_detalle
        ),
        inserted AS (
          INSERT INTO detalle_pedido (
            id_pedido, id_producto, cantidad, precio, subtotal, observaciones, unidad_venta, peso_real, vendido_por_unidad
          )
          SELECT u.id_pedido, d.product_id, d.cantidad::numeric, NULLIF(d.precio, '')::numeric,
                 NULLIF(d.subtotal, '')::numeric, d.observaciones, d.unidad, NULLIF(d.peso, '')::numeric, d.unidad = 'unidad'
          FROM updated u
          CROSS JOIN unnest(
            ${productIds}::int[], ${quantities}::text[], ${prices}::text[], ${subtotals}::text[],
            ${detailNotes}::text[], ${detailUnits}::text[], ${detailWeights}::text[]
          ) AS d(product_id, cantidad, precio, subtotal, observaciones, unidad, peso)
          RETURNING id_detalle
        ),
        audited AS (
          INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, datos_despues, resumen)
          SELECT u.id_pedido, 'editado', ${beforeJson}::jsonb, ${afterJson}::jsonb, ${editResumen}::text
          FROM updated u
          RETURNING id
        )
        SELECT (SELECT id_pedido FROM updated) AS updated_id,
               (SELECT count(*) FROM inserted) AS inserted_count,
               (SELECT count(*) FROM audited) AS audit_count
      `,
    ]

    const results = await sql.transaction(transactionQueries)
    const writeResult = results?.[transactionQueries.length - 1]
    const updatedRow = Array.isArray(writeResult) ? writeResult[0] : undefined
    if (updatedRow && Object.prototype.hasOwnProperty.call(updatedRow, "updated_id") && updatedRow.updated_id == null) {
      return NextResponse.json(
        { error: "El pedido fue modificado por otra persona. Recargá el pedido antes de volver a guardarlo." },
        { status: 409 },
      )
    }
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
