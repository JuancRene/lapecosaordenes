import { NextResponse } from "next/server"
import { getPedidosWithDetails } from "@/lib/database"
import { withDbRetry } from "@/lib/db-retry"
import { neon } from "@neondatabase/serverless"
import {
  isPlaceholderPhone,
  MIN_NEW_PHONE_DIGITS,
  ORDER_ID_LOCK,
  OVERFLOW_ID_MAX,
  OVERFLOW_ID_MIN,
  phoneDigits,
  serviceDateError,
  ticketRangeFor,
  timestampFromClock,
} from "@/lib/order-ids"
import { nullableNumber, roundMoney, sqlNumber } from "@/lib/order-money"
import { describeOrderCreated, ensureOrderSafetySchema, isOverflowFlag } from "@/lib/order-safety"
import { formatClientFullName, normalizeStoredNombre } from "@/lib/client-fields"

const sql = neon(process.env.DATABASE_URL!)

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const orders = await withDbRetry(() => getPedidosWithDetails())

    console.log("[v0] Total de pedidos devueltos:", orders.length)

    if (orders.length > 0) {
      console.log("[v0] Primera orden del DB:", {
        id: orders[0].id_pedido,
        cliente: formatClientFullName(orders[0].nombre_cliente, orders[0].apellido_cliente),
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
        nombre: formatClientFullName(juanCruzOrder.nombre_cliente, juanCruzOrder.apellido_cliente),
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
    const nombreCliente = normalizeStoredNombre(customer.nombre)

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

    // Vacío o solo ceros no identifica a un cliente: el pedido queda suelto, sin ficha.
    const rawTelefono = customer?.telefono == null ? "" : String(customer.telefono).trim()
    const sinTelefono = isPlaceholderPhone(rawTelefono)
    const telefono = sinTelefono ? "" : rawTelefono
    const linkCustomer = !sinTelefono
    if (linkCustomer && phoneDigits(telefono).length < MIN_NEW_PHONE_DIGITS) {
      const existingPhone = await sql`SELECT id FROM clientes WHERE telefono = ${telefono} LIMIT 1`
      if (existingPhone.length === 0) {
        return NextResponse.json(
          { error: "El teléfono debe tener al menos 6 dígitos. Si el cliente ya existe, elegilo de la búsqueda." },
          { status: 400 },
        )
      }
    }

    const fechaRetiro = customer.tipoEntrega === "envio" ? null : customer.fechaRetiro || null
    const fechaEnvio = customer.tipoEntrega === "envio" ? customer.fechaEnvio || null : null
    const selectedDate = customer.tipoEntrega === "envio" ? fechaEnvio : fechaRetiro
    const dateError = serviceDateError(selectedDate, customer.tipoEntrega === "envio" ? "envio" : "retiro")
    if (dateError) return NextResponse.json({ error: dateError }, { status: 400 })

    const idRange = ticketRangeFor(String(selectedDate))
    if (!idRange) {
      return NextResponse.json({ error: "La fecha debe ser un día válido: 23, 24, 30 o 31, con una hora válida." }, { status: 400 })
    }
    const fechaRetiroAjustada = fechaRetiro ? timestampFromClock(String(fechaRetiro)) : null
    const fechaEnvioAjustada = fechaEnvio ? timestampFromClock(String(fechaEnvio)) : null

    const productIds: number[] = []
    const quantities: string[] = []
    const prices: string[] = []
    const subtotals: string[] = []
    const observations: string[] = []
    const units: string[] = []
    const weights: string[] = []
    let itemsTotal = 0

    for (const item of cart) {
      const productId = Number(item?.produto?.id_produto)
      if (!Number.isSafeInteger(productId) || productId <= 0 || productId === 999) continue
      const tipo = item.produto.tipo_precio
      const unit = item.unidad_venta || (tipo === "peso" || tipo === "kilo" ? "kg" : tipo === "porcion" ? "porcion" : "unidad")
      const price = Number(item.produto.precio_unitario || 0)
      const cantidad = Number(item.cantidad)
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        return NextResponse.json({ error: "Cada producto debe tener una cantidad mayor a 0." }, { status: 400 })
      }
      const soldByUnit = unit === "unidad"
      const isWeight = tipo === "peso" || tipo === "kilo"
      let weight = nullableNumber(item.peso_real)
      if (isWeight && !soldByUnit) {
        if (item.peso != null && item.unit === "g") weight = Number(item.peso) / 1000
        else if (weight == null && item.peso != null) weight = Number(item.peso)
        else if (weight == null) weight = cantidad
      }
      let lineTotal: number | null = null
      if (isWeight && soldByUnit && weight == null) lineTotal = null
      else if (isWeight && weight != null) lineTotal = roundMoney(weight * price)
      else lineTotal = roundMoney(cantidad * price)
      if (lineTotal != null) itemsTotal += lineTotal

      productIds.push(productId)
      quantities.push(String(cantidad))
      prices.push(sqlNumber(Number.isFinite(price) ? price : null))
      subtotals.push(sqlNumber(lineTotal))
      observations.push(String(item.observaciones || "").slice(0, 2000))
      units.push(unit)
      weights.push(sqlNumber(weight))
    }

    if (productIds.length === 0) {
      return NextResponse.json({ error: "El pedido debe incluir al menos un producto." }, { status: 400 })
    }

    const shipping = customer.tipoEntrega === "envio" ? roundMoney(Number(costo_envio ?? 0)) : 0
    const total = itemsTotal + shipping
    const apellido = typeof customer.apellido === "string" ? customer.apellido.trim() : ""
    const createResumen = describeOrderCreated(total)
    const createResumenExtra = `${createResumen}. Turno completo: número extra`
    // jsonb_build_object es VARIADIC "any": un $N sin cast falla con 42P18.
    // El JSON se arma acá, igual que en PUT /api/orders/[id].
    const createdAfterJson = JSON.stringify({
      total,
      nombre_cliente: nombreCliente,
      apellido_cliente: apellido === "" ? null : apellido,
      tipo_pedido: customer.tipoEntrega,
      estado: "pendiente",
    })

    await ensureOrderSafetySchema()

    const results = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(${ORDER_ID_LOCK}::bigint)`,
      sql`
        WITH rango AS (
          SELECT gs AS id_pedido
          FROM generate_series(${idRange.min}::int, ${idRange.max}::int) gs
          WHERE NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.id_pedido = gs)
          ORDER BY gs
          LIMIT 1
        ),
        extra AS (
          SELECT gs AS id_pedido
          FROM generate_series(${OVERFLOW_ID_MIN}::int, ${OVERFLOW_ID_MAX}::int) gs
          WHERE NOT EXISTS (SELECT 1 FROM rango)
            AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.id_pedido = gs)
          ORDER BY gs
          LIMIT 1
        ),
        chosen AS (
          SELECT id_pedido, false AS overflow FROM rango
          UNION ALL
          SELECT id_pedido, true AS overflow FROM extra
        ),
        upsert AS (
          INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
          SELECT ${nombreCliente}::text, NULLIF(${apellido}::text, ''), ${telefono}::text, NULLIF(${direccionCompleta}::text, ''),
                 NULLIF(${calleValue}::text, ''), NULLIF(${numeroValue}::text, ''), NULLIF(${pisoValue}::text, ''), NULLIF(${deptoValue}::text, '')
          WHERE ${linkCustomer}::boolean
          ON CONFLICT (telefono) DO UPDATE SET
            nombre = COALESCE(NULLIF(EXCLUDED.nombre, ''), clientes.nombre),
            apellido = COALESCE(NULLIF(EXCLUDED.apellido, ''), clientes.apellido),
            direccion = COALESCE(NULLIF(EXCLUDED.direccion, ''), clientes.direccion),
            calle = COALESCE(NULLIF(EXCLUDED.calle, ''), clientes.calle),
            numero_calle = COALESCE(NULLIF(EXCLUDED.numero_calle, ''), clientes.numero_calle),
            piso = COALESCE(NULLIF(EXCLUDED.piso, ''), clientes.piso),
            departamento = COALESCE(NULLIF(EXCLUDED.departamento, ''), clientes.departamento),
            fecha_actualizacion = CURRENT_TIMESTAMP
          RETURNING id
        ),
        inserted AS (
          INSERT INTO pedidos (
            id_pedido, id_cliente, nombre_cliente, apellido_cliente, telefono_cliente, tipo_pedido,
            id_empleado, vendedor_numero, estado, total, observaciones, hora_creacion, costo_envio,
            fecha_retiro, fecha_envio, metodo_pago, tomado_por_telefono
          )
          SELECT chosen.id_pedido, (SELECT id FROM upsert), ${nombreCliente}::text, NULLIF(${apellido}::text, ''), ${telefono}::text,
                 ${customer.tipoEntrega}::text, ${employeeId}::int, ${vendedorNumeroNormalizado}::text, 'pendiente', ${total}::numeric,
                 ${observaciones || ""}::text, NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires', ${shipping}::numeric,
                 ${fechaRetiroAjustada}::timestamp, ${fechaEnvioAjustada}::timestamp, ${customer.metodoPago || "efectivo"}::text,
                 ${Boolean(customer.tomadoPorTelefono)}::boolean
          FROM chosen
          RETURNING id_pedido
        ),
        details AS (
          INSERT INTO detalle_pedido (
            id_pedido, id_producto, cantidad, precio, subtotal, observaciones, vendido_por_unidad, unidad_venta, peso_real, fecha_creacion
          )
          SELECT i.id_pedido, d.product_id, d.cantidad::numeric, NULLIF(d.precio, '')::numeric, NULLIF(d.subtotal, '')::numeric,
                 d.observaciones, d.unidad = 'unidad', d.unidad, NULLIF(d.peso, '')::numeric,
                 NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
          FROM inserted i
          CROSS JOIN unnest(
            ${productIds}::int[], ${quantities}::text[], ${prices}::text[], ${subtotals}::text[],
            ${observations}::text[], ${units}::text[], ${weights}::text[]
          ) AS d(product_id, cantidad, precio, subtotal, observaciones, unidad, peso)
          RETURNING id_detalle
        ),
        audited AS (
          INSERT INTO auditoria_pedidos (id_pedido, accion, datos_despues, resumen)
          SELECT i.id_pedido, 'creado',
                 ${createdAfterJson}::jsonb,
                 CASE
                   WHEN (SELECT overflow FROM chosen) THEN ${createResumenExtra}::text
                   ELSE ${createResumen}::text
                 END
          FROM inserted i
          RETURNING id
        )
        SELECT (SELECT id_pedido FROM inserted) AS id_pedido,
               (SELECT overflow FROM chosen) AS overflow,
               (SELECT count(*) FROM audited) AS audit_count
      `,
    ])

    const created = results?.[1]?.[0]
    const orderId = created?.id_pedido
    if (!orderId) {
      return NextResponse.json(
        {
          error: `No hay números libres para ese turno (rango ${idRange.min} a ${idRange.max}) ni en la numeración extra desde ${OVERFLOW_ID_MIN}. No se modificó ningún pedido.`,
        },
        { status: 409 },
      )
    }

    const overflow = isOverflowFlag(created?.overflow)
    return NextResponse.json({
      orderId,
      overflow,
      message: overflow ? `Turno completo: se asignó el número extra #${orderId}` : "Order created successfully",
    })
  } catch (error) {
    console.error("Orders API: Error creating order:", error)
    return NextResponse.json(
      { error: "Failed to create order", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    )
  }
}
