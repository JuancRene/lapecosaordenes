import { NextResponse } from "next/server"
import { getPedidosWithDetails } from "@/lib/database"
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
      id_cliente: order.id_cliente,
      id_empleado: order.id_empleado,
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

    // El nombre es opcional: si no viene se guarda vacío (sin pisar el nombre de un cliente existente).
    const nombreCliente = typeof customer.nombre === "string" ? customer.nombre.trim() : ""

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

    // "0" is used as a placeholder, so it must not merge unrelated customers into one record.
    // The order itself keeps the customer name and phone; a real phone can still link to a customer.
    let clienteId: number | null = null
    if (String(customer.telefono || "").trim() !== "0") {
      const clienteResult = await sql`
        INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
        VALUES (
          ${nombreCliente},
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
          nombre = COALESCE(NULLIF(EXCLUDED.nombre, ''), clientes.nombre),
          apellido = EXCLUDED.apellido,
          direccion = EXCLUDED.direccion,
          calle = EXCLUDED.calle,
          numero_calle = EXCLUDED.numero_calle,
          piso = EXCLUDED.piso,
          departamento = EXCLUDED.departamento,
          fecha_actualizacion = CURRENT_TIMESTAMP
        RETURNING id
      `
      clienteId = clienteResult[0].id
    }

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

    const isSpecialDate = (dateStr: string | null) => {
      if (!dateStr) return false
      const date = new Date(dateStr)
      const month = date.getMonth() + 1
      const day = date.getDate()

      return month === 12 && (day === 23 || day === 24 || day === 30 || day === 31)
    }

    const getShiftFromTime = (dateStr: string | null) => {
      if (!dateStr) return "tarde"
      const date = new Date(dateStr)
      const hour = date.getHours()

      return hour < 14 ? "mañana" : "tarde"
    }

    const getIdRangeForSpecialDate = (dateStr: string, shift: string): { min: number; max: number } => {
      const date = new Date(dateStr)
      const day = date.getDate()

      // 23/12 de mañana: 001 al 050 | 23/12 de tarde: 051 al 100
      // 24/12 de mañana: 101 al 250 | 24/12 de tarde: 251 al 400
      // 30/12 de mañana: 401 al 450 | 30/12 de tarde: 451 al 500
      // 31/12 de mañana: 501 al 650 | 31/12 de tarde: 651 al 800

      if (day === 23) {
        return shift === "mañana" ? { min: 1, max: 50 } : { min: 51, max: 100 }
      } else if (day === 24) {
        return shift === "mañana" ? { min: 101, max: 250 } : { min: 251, max: 400 }
      } else if (day === 30) {
        return shift === "mañana" ? { min: 401, max: 450 } : { min: 451, max: 500 }
      } else if (day === 31) {
        return shift === "mañana" ? { min: 501, max: 650 } : { min: 651, max: 800 }
      }

      return { min: 1, max: 1000 }
    }

    let nextOrderId = 1

    // La fecha que define el rango de IDs es la del pedido: la de envío para los envíos
    // y la de retiro para el resto. Antes se usaba siempre fecha_retiro, que en los envíos
    // es null, y esos pedidos quedaban fuera del rango y de la búsqueda de IDs ocupados.
    const orderDate = String(selectedDate)

    if (isSpecialDate(orderDate)) {
      const shift = getShiftFromTime(orderDate)
      const orderDateValue = new Date(orderDate)
      const dateKey = `${orderDateValue.getFullYear()}-${String(orderDateValue.getMonth() + 1).padStart(2, "0")}-${String(orderDateValue.getDate()).padStart(2, "0")}`

      const idRange = getIdRangeForSpecialDate(orderDate, shift)

      // Un ID está ocupado si algún pedido de ese día (de retiro o de envío) ya lo usa.
      const existingOrders = await sql`
        SELECT id_pedido FROM pedidos
        WHERE (
          DATE(fecha_retiro AT TIME ZONE 'America/Argentina/Buenos_Aires') = ${dateKey}::date
          OR DATE(fecha_envio AT TIME ZONE 'America/Argentina/Buenos_Aires') = ${dateKey}::date
        )
        AND id_pedido BETWEEN ${idRange.min} AND ${idRange.max}
        ORDER BY id_pedido ASC
      `

      const existingIds = existingOrders.map((row: any) => row.id_pedido)
      nextOrderId = idRange.min

      for (let i = idRange.min; i <= idRange.max; i++) {
        if (!existingIds.includes(i)) {
          nextOrderId = i
          break
        }
      }

      console.log(
        `[v0] Special date detected: ${dateKey}, shift: ${shift}, range: ${idRange.min}-${idRange.max}, assigned ID: ${nextOrderId}`,
      )

      const existingOrder = await sql`
        SELECT id_pedido FROM pedidos WHERE id_pedido = ${nextOrderId}
      `

      if (existingOrder.length > 0) {
        console.log(`[v0] Deleting existing order with ID ${nextOrderId} before creating new one`)

        await sql`DELETE FROM detalle_pedido WHERE id_pedido = ${nextOrderId}`
        await sql`DELETE FROM pedidos WHERE id_pedido = ${nextOrderId}`
      }
    } else {
      const existingOrdersResult = await sql`
        SELECT id_pedido FROM pedidos ORDER BY id_pedido ASC
      `

      const existingIds = existingOrdersResult.map((row: any) => row.id_pedido)

      for (let i = 0; i < existingIds.length; i++) {
        if (existingIds[i] !== nextOrderId) {
          break
        }
        nextOrderId++
      }
    }

    const orderResult = await sql`
      INSERT INTO pedidos (
        id_pedido,
        id_cliente,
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
        ${nextOrderId},
        ${clienteId},
        ${nombreCliente},
        ${customer.apellido || null},
        ${customer.telefono},
        ${customer.tipoEntrega}, 
        ${employeeId},
        ${vendedorNumeroNormalizado},
        'pendiente', 
        ${Math.round(total)},
        ${observaciones || ""},
        NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires',
        ${costo_envio || 0},
        ${fechaRetiroAjustada},
        ${fechaEnvioAjustada},
        ${customer.metodoPago || "efectivo"},
        ${customer.tomadoPorTelefono || false}
      ) RETURNING id_pedido
    `

    console.log("[v0] API POST - Order inserted with id_empleado:", employeeId, "and costo_envio:", costo_envio || 0)

    const orderId = orderResult[0].id_pedido

    for (const item of cart) {
      const itemTotal =
        item.produto.tipo_precio === "peso"
          ? (item.peso && item.unit === "g" ? item.peso / 1000 : item.peso || item.cantidad) *
            Number(item.produto.precio_unitario || 0)
          : item.cantidad * Number(item.produto.precio_unitario || 0)

      const vendidoPorUnidad = item.unidad_venta === "unidad"

      await sql`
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
          ${item.produto.id_produto}, 
          ${item.cantidad}, 
          ${Number(item.produto.precio_unitario || 0)}, 
          ${Math.round(itemTotal)},
          ${item.observaciones || ""},
          ${vendidoPorUnidad},
          ${item.unidad_venta || "kg"},
          ${item.peso_real || null},
          NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
        )
      `
    }

    return NextResponse.json({ orderId, message: "Order created successfully" })
  } catch (error) {
    console.error("Orders API: Error creating order:", error)
    return NextResponse.json(
      { error: "Failed to create order", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    )
  }
}
