import { NextResponse } from "next/server"
import { getPedidosWithDetails } from "@/lib/database"
import { rowsOf } from "@/lib/db-errors"
import { finiteNumber, parsePositiveInt } from "@/lib/numbers"
import { allocateUniqueId, getShiftIdRange, shiftFromHour } from "@/lib/order-numbers"
import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL!)

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const orders = await getPedidosWithDetails()

    console.log("[v0] Total de pedidos devueltos:", orders.length)

    if (orders.length > 0) {
      console.log("[v0] Primera orden del DB:", {
        id: orders[0].id_pedido,
        cliente: `${orders[0].nombre_cliente} ${orders[0].apellido_cliente}`,
        id_empleado: orders[0].id_empleado,
        empleado_nombre: orders[0].empleado_nombre,
        id_empleado_editor: orders[0].id_empleado_editor,
        empleado_editor_nombre: orders[0].empleado_editor_nombre,
      })
    }

    // Buscar específicamente el pedido de Juan Cruz
    const juanCruzOrder = orders.find(
      (o) =>
        o.telefono_cliente === "3436238873" ||
        (o.nombre_cliente?.includes("Juan") && o.apellido_cliente?.includes("Rene")),
    )

    if (juanCruzOrder) {
      console.log("[v0] Pedido de Juan Cruz encontrado:", {
        id: juanCruzOrder.id_pedido,
        nombre: `${juanCruzOrder.nombre_cliente} ${juanCruzOrder.apellido_cliente}`,
        telefono: juanCruzOrder.telefono_cliente,
        id_empleado: juanCruzOrder.id_empleado,
        empleado_nombre: juanCruzOrder.empleado_nombre,
        id_empleado_editor: juanCruzOrder.id_empleado_editor,
        empleado_editor_nombre: juanCruzOrder.empleado_editor_nombre,
      })
    } else {
      console.log("[v0] No se encontró el pedido de Juan Cruz en la lista")
    }

    const transformedOrders = orders.map((order) => ({
      id_pedido: order.id_pedido,
      nombre_cliente: order.nombre_cliente,
      apellido_cliente: order.apellido_cliente,
      telefono_cliente: order.telefono_cliente,
      empleado_nombre: order.empleado_nombre || "-",
      empleado_editor_nombre: order.empleado_editor_nombre || "-",
      vendedor_numero: order.vendedor_numero || null,
      estado: order.estado,
      fecha: order.fecha_string || order.hora_creacion,
      total: order.total || 0,
      tipo_pedido: order.tipo_pedido,
      observaciones: order.observaciones,
      detalles: order.detalles || [],
      tomado_por_telefono: order.tomado_por_telefono,
      fecha_retiro: order.fecha_retiro,
      fecha_envio: order.fecha_envio,
      costo_envio: order.costo_envio,
      metodo_pago: order.metodo_pago,
      cliente_direccion: order.cliente_direccion,
      cliente_calle: order.cliente_calle,
      cliente_numero_calle: order.cliente_numero_calle,
      cliente_piso: order.cliente_piso,
      cliente_departamento: order.cliente_departamento,
    }))

    const juanCruzTransformed = transformedOrders.find((o) => o.telefono_cliente === "3436238873")
    if (juanCruzTransformed) {
      console.log("[v0] Pedido de Juan Cruz después de transformación:", {
        id: juanCruzTransformed.id_pedido,
        empleado_nombre: juanCruzTransformed.empleado_nombre,
        empleado_editor_nombre: juanCruzTransformed.empleado_editor_nombre,
      })
    }

    return NextResponse.json(transformedOrders, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    })
  } catch (error) {
    console.error("Orders API error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    const statusCode = errorMessage.includes("rate limit") || errorMessage.includes("Too Many") ? 429 : 500

    return NextResponse.json(
      {
        error: "Failed to fetch orders",
        details: errorMessage,
      },
      { status: statusCode },
    )
  }
}

export async function POST(request: Request) {
  try {
    const { customer, cart, employeeId, vendedorNumero, observaciones, costo_envio } = await request.json()
    const vendedorNumeroNormalizado = String(vendedorNumero ?? "").trim()

    if (!/^\d{1,2}$/.test(vendedorNumeroNormalizado)) {
      return NextResponse.json({ error: "El número de vendedor debe tener uno o dos dígitos." }, { status: 400 })
    }

    console.log("[v0] API POST - employeeId received:", employeeId)
    console.log("[v0] API POST - costo_envio received:", costo_envio)
    console.log("[v0] API POST - customer.tipoEntrega:", customer.tipoEntrega)

    const calleValue = customer.calle || ""
    const numeroValue = customer.numero_calle || customer.direccion || ""
    const pisoValue = customer.piso || ""
    const deptoValue = customer.departamento || ""

    console.log("[v0] API POST - Received customer address data:", {
      calle: customer.calle,
      numero_calle: customer.numero_calle,
      piso: customer.piso,
      departamento: customer.departamento,
      direccion: customer.direccion,
      calleValue,
      numeroValue,
      pisoValue,
      deptoValue,
    })

    // Construir dirección completa formateada para el campo 'direccion'
    const direccionCompleta = [calleValue, numeroValue, pisoValue, deptoValue].filter(Boolean).join(" ")

    console.log("[v0] Mapping customer address fields:", {
      calle: calleValue,
      numero_calle: numeroValue,
      piso: pisoValue,
      departamento: deptoValue,
      direccion_completa: direccionCompleta,
    })

    // Actualizar o crear cliente con los campos correctamente mapeados y obtener su id
    const clienteResult = await sql`
      INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
      VALUES (
        ${customer.nombre}, 
        ${customer.apellido || null},
        ${customer.telefono}, 
        ${direccionCompleta},
        ${calleValue},
        ${numeroValue},
        ${pisoValue || null},
        ${deptoValue || null}
      )
      ON CONFLICT (telefono)
      DO UPDATE SET 
        nombre = EXCLUDED.nombre,
        apellido = EXCLUDED.apellido,
        direccion = EXCLUDED.direccion,
        calle = EXCLUDED.calle,
        numero_calle = EXCLUDED.numero_calle,
        piso = EXCLUDED.piso,
        departamento = EXCLUDED.departamento,
        fecha_actualizacion = CURRENT_TIMESTAMP
      RETURNING id
    `

    const clienteId = clienteResult[0].id

    const total = cart.reduce((sum: number, item: any) => {
      if (item.produto.tipo_precio === "peso") {
        const weightInKg = item.peso && item.unit === "g" ? item.peso / 1000 : item.peso || item.cantidad
        return sum + weightInKg * Number(item.produto.precio_unitario || 0)
      } else {
        return sum + item.cantidad * Number(item.produto.precio_unitario || 0)
      }
    }, 0)

    const now = new Date()
    const argentinaTime = new Date(now.toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires" }))

    const formatLocalDateTime = (date: Date) => {
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, "0")
      const day = String(date.getDate()).padStart(2, "0")
      const hours = String(date.getHours()).padStart(2, "0")
      const minutes = String(date.getMinutes()).padStart(2, "0")
      const seconds = String(date.getSeconds()).padStart(2, "0")
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
    }

    const fechaRetiro = customer.fechaRetiro || null
    const fechaEnvio = customer.tipoEntrega === "envio" && customer.fechaEnvio ? customer.fechaEnvio : null
    const selectedDate = customer.tipoEntrega === "envio" ? fechaEnvio : fechaRetiro
    if (!selectedDate) {
      return NextResponse.json({ error: "La fecha y el turno de retiro son obligatorios." }, { status: 400 })
    }
    const [datePart, timePart] = String(selectedDate).split("T")
    const [year, month, day] = (datePart || "").split("-").map(Number)
    const parsedDate = new Date(year, month - 1, day)
    const validCalendarDate = year && month && day && parsedDate.getFullYear() === year && parsedDate.getMonth() === month - 1 && parsedDate.getDate() === day
    if (!validCalendarDate || month !== 12 || ![23, 24, 30, 31].includes(day)) {
      return NextResponse.json({ error: "La fecha debe ser un día válido: 23, 24, 30 o 31." }, { status: 400 })
    }
    const validTime = typeof timePart === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timePart)
    if (!validTime) {
      const fieldName = customer.tipoEntrega === "envio" ? "envío" : "retiro"
      return NextResponse.json({ error: `La hora de ${fieldName} es obligatoria o inválida.` }, { status: 400 })
    }

    let fechaRetiroAjustada = fechaRetiro
    if (fechaRetiro) {
      // customer.fechaRetiro viene como "2025-12-24T10:00" (hora local)
      // Necesitamos agregarle ":00" para los segundos y convertirlo a timestamp local
      const fechaRetiroStr = fechaRetiro.includes(":00:") ? fechaRetiro : `${fechaRetiro}:00`
      fechaRetiroAjustada = fechaRetiroStr
    }

    let fechaEnvioAjustada = fechaEnvio
    if (fechaEnvio) {
      // customer.fechaEnvio viene como "2025-12-24T10:00" (hora local)
      const fechaEnvioStr = fechaEnvio.includes(":00:") ? fechaEnvio : `${fechaEnvio}:00`
      fechaEnvioAjustada = fechaEnvioStr
    }

    const hour = Number(timePart.slice(0, 2))
    const shift = shiftFromHour(hour)
    const idRange = getShiftIdRange(day, shift)
    if (!idRange) {
      return NextResponse.json({ error: "No hay un rango de números para esa fecha." }, { status: 400 })
    }

    const safeTotal = Number.isFinite(total) ? Math.round(total) : 0
    const lines: Array<{
      productId: number
      cantidad: number
      precio: number
      subtotal: number
      observaciones: string
      vendidoPorUnidad: boolean
      unidadVenta: string
      pesoReal: number | null
    }> = []
    for (const item of cart) {
      const productId = parsePositiveInt(item?.produto?.id_produto)
      if (productId == null) {
        return NextResponse.json(
          { error: "Hay un producto del pedido sin un ID válido. No se creó el pedido." },
          { status: 400 },
        )
      }

      const unitPrice = finiteNumber(item?.produto?.precio_unitario, 0)
      const quantityForTotal =
        item?.produto?.tipo_precio === "peso"
          ? finiteNumber(item?.peso && item?.unit === "g" ? Number(item.peso) / 1000 : item?.peso || item?.cantidad, 0)
          : finiteNumber(item?.cantidad, 0)
      const itemTotal = quantityForTotal * unitPrice

      lines.push({
        productId,
        cantidad: finiteNumber(item?.cantidad, 0),
        precio: unitPrice,
        subtotal: Number.isFinite(itemTotal) ? Math.round(itemTotal) : 0,
        observaciones: item?.observaciones || "",
        vendidoPorUnidad: item?.unidad_venta === "unidad",
        unidadVenta: item?.unidad_venta || "kg",
        pesoReal: item?.peso_real == null || item?.peso_real === "" ? null : finiteNumber(item.peso_real, 0),
      })
    }

    const allocation = await allocateUniqueId({
      min: idRange.min,
      max: idRange.max,
      readTaken: async () => {
        const existing = await sql`
          SELECT id_pedido FROM pedidos
          WHERE id_pedido BETWEEN ${idRange.min} AND ${idRange.max}
        `
        return rowsOf<{ id_pedido: number }>(existing).map((row) => Number(row.id_pedido))
      },
      tryInsert: async (orderId) => {
        const queries = [
          sql`
            INSERT INTO pedidos (
              id_pedido,
              nombre_cliente,
              apellido_cliente,
              telefono_cliente,
              tipo_pedido,
              id_empleado,
              vendedor_numero,
              estado,
              total,
              observaciones,
              hora_creacion,
              costo_envio,
              fecha_retiro,
              fecha_envio,
              metodo_pago,
              tomado_por_telefono
            ) VALUES (
              ${orderId},
              ${customer.nombre},
              ${customer.apellido || null},
              ${customer.telefono},
              ${customer.tipoEntrega},
              ${employeeId},
              ${vendedorNumeroNormalizado},
              'pendiente',
              ${safeTotal},
              ${observaciones || ""},
              NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires',
              ${finiteNumber(costo_envio, 0)},
              ${fechaRetiroAjustada},
              ${fechaEnvioAjustada},
              ${customer.metodoPago || "efectivo"},
              ${customer.tomadoPorTelefono || false}
            )
          `,
          ...lines.map(
            (item) => sql`
              INSERT INTO detalle_pedido (
                id_pedido,
                id_producto,
                cantidad,
                precio,
                subtotal,
                observaciones,
                vendido_por_unidad,
                unidad_venta,
                peso_real,
                fecha_creacion
              ) VALUES (
                ${orderId},
                ${item.productId},
                ${item.cantidad},
                ${item.precio},
                ${item.subtotal},
                ${item.observaciones},
                ${item.vendidoPorUnidad},
                ${item.unidadVenta},
                ${item.pesoReal},
                NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
              )
            `,
          ),
        ]
        await sql.transaction(queries)
      },
    })

    if (!allocation.ok && allocation.reason === "range_full") {
      return NextResponse.json(
        {
          error: `El turno del ${day}/12 (${shift}) ya no tiene números libres (del ${idRange.min} al ${idRange.max}). No se creó el pedido para no pisar uno existente.`,
        },
        { status: 409 },
      )
    }

    if (!allocation.ok) {
      return NextResponse.json(
        { error: "No se pudo asignar un número de pedido único. Intentá de nuevo: no se guardó nada." },
        { status: 503 },
      )
    }

    return NextResponse.json({ orderId: allocation.id, message: "Order created successfully" })
  } catch (error) {
    console.error("Orders API: Error creating order:", error)
    return NextResponse.json(
      { error: "Failed to create order", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    )
  }
}
