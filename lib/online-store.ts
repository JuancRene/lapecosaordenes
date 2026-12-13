import { randomBytes } from "node:crypto"
import { getDatabase } from "./database"
import { rowsOf } from "./db-errors"
import { allocateUniqueId, getShiftIdRange } from "./order-numbers"
import { argentinaToday, parseOnlineHours, shiftLabel, type ShiftId } from "./online-hours"
import {
  customerStatus,
  orderSchedule,
  phoneLookupKeys,
  publicImage,
  quoteOrder,
  ONLINE_STATUS,
  type CatalogProduct,
  type PublicOrderInput,
} from "./online-order"
import { ensureOnlineOrdersSchema } from "./online-schema"
import { iniciarPago, pagoDesdeEleccion, pagosPublicos, textoPago } from "./payments"
import { parseNonNegativePrice } from "./numbers"

type ProductRow = {
  id_producto: number
  nombre: string
  descripcion: string | null
  imagen: string | null
  precio_unitario: number | string | null
  tipo_precio: string
  categoria: string | null
}

function catalogFrom(rows: ProductRow[]): CatalogProduct[] {
  return rows
    .filter((row) => Number(row.id_producto) !== 999)
    .map((row) => ({
      id: Number(row.id_producto),
      nombre: row.nombre,
      descripcion: row.descripcion?.trim() || null,
      imagen: publicImage(row.imagen),
      precio: Number(row.precio_unitario),
      tipoPrecio: row.tipo_precio,
      categoria: row.categoria?.trim() || "Otros",
    }))
}

async function readSettings() {
  const db = getDatabase()
  const rows = rowsOf<{ clave: string; valor: string | null }>(await db`
    SELECT clave, valor FROM configuracion
    WHERE clave IN ('pedidos_online', 'horarios_online', 'costo_envio')
  `)
  const map = new Map(rows.map((row) => [row.clave, row.valor]))
  const year = argentinaToday().year
  const hours = parseOnlineHours(map.get("horarios_online"), year)
  const fallback = parseOnlineHours("", year)
  const parsedHours = hours.ok ? hours.hours : fallback.ok ? fallback.hours : []
  return {
    abierto: map.get("pedidos_online") === "true",
    parsedHours,
    costoEnvio: parseNonNegativePrice(map.get("costo_envio") ?? ""),
  }
}

export async function getPublicMenu() {
  await ensureOnlineOrdersSchema()
  const db = getDatabase()
  const settings = await readSettings()
  const today = argentinaToday().iso
  const products = catalogFrom(rowsOf<ProductRow>(await db`
    SELECT id_producto, nombre, descripcion, imagen, precio_unitario, tipo_precio, categoria
    FROM productos
    WHERE activo = true
      AND disponible_online = true
      AND id_producto <> 999
      AND precio_unitario IS NOT NULL
    ORDER BY categoria, nombre
  `))

  const grouped = new Map<string, CatalogProduct[]>()
  for (const product of products) {
    const list = grouped.get(product.categoria) ?? []
    list.push(product)
    grouped.set(product.categoria, list)
  }

  return {
    abierto: settings.abierto,
    costoEnvio: settings.costoEnvio,
    turnos: settings.parsedHours.filter((day) => day.fecha >= today),
    categorias: [...grouped.entries()].map(([nombre, productos]) => ({ nombre, productos })),
    pagos: pagosPublicos().filter((pago) => pago.disponible),
  }
}

async function rememberCustomer(order: PublicOrderInput): Promise<string> {
  const db = getDatabase()
  const keys = phoneLookupKeys(order.telefono)
  const slots = [0, 1, 2, 3, 4, 5].map((index) => keys[index] || order.telefono)
  const found = rowsOf<{ id: number; telefono: string }>(await db`
    SELECT id, telefono
    FROM clientes
    WHERE regexp_replace(COALESCE(telefono, ''), '[^0-9]', '', 'g') IN (${slots[0]}, ${slots[1]}, ${slots[2]}, ${slots[3]}, ${slots[4]}, ${slots[5]})
    ORDER BY fecha_actualizacion DESC NULLS LAST
    LIMIT 1
  `)

  const direccion = [order.calle, order.numero, order.piso, order.departamento].filter(Boolean).join(" ")
  if (found[0]) {
    if (order.tipo === "envio") {
      await db`
        UPDATE clientes
        SET nombre = ${order.nombre},
            apellido = ${order.apellido},
            direccion = ${direccion},
            calle = ${order.calle},
            numero_calle = ${order.numero},
            piso = ${order.piso},
            departamento = ${order.departamento},
            fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id = ${found[0].id}
      `
    } else {
      await db`
        UPDATE clientes
        SET nombre = ${order.nombre},
            apellido = COALESCE(${order.apellido}, apellido),
            fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id = ${found[0].id}
      `
    }
    return found[0].telefono
  }

  await db`
    INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
    VALUES (
      ${order.nombre},
      ${order.apellido},
      ${order.telefono},
      ${direccion || null},
      ${order.calle || null},
      ${order.numero || null},
      ${order.piso},
      ${order.departamento}
    )
  `
  return order.telefono
}

export async function createOnlineOrder(order: PublicOrderInput): Promise<{ status: number; body: Record<string, unknown> }> {
  await ensureOnlineOrdersSchema()
  const settings = await readSettings()
  if (!settings.abierto) {
    return { status: 403, body: { error: "En este momento el local no toma pedidos online." } }
  }

  const today = argentinaToday().iso
  const schedule = orderSchedule(settings.parsedHours, order.fecha, order.turno, today)
  if (!schedule.ok) return { status: 400, body: { error: schedule.error } }

  const pago = pagoDesdeEleccion(order.pago)
  if (!pago || !pagosPublicos().some((item) => item.id === pago.metodo && item.disponible)) {
    return { status: 400, body: { error: "Elegí efectivo o transferencia. El pago es al recibir el pedido." } }
  }
  const inicio = await iniciarPago(pago)
  if (!inicio.listo) return { status: 400, body: { error: inicio.motivo } }

  if (order.tipo === "envio" && settings.costoEnvio == null) {
    return { status: 400, body: { error: "El local todavía no cargó el costo de envío." } }
  }

  const db = getDatabase()
  const catalogRows = catalogFrom(rowsOf<ProductRow>(await db`
    SELECT id_producto, nombre, descripcion, imagen, precio_unitario, tipo_precio, categoria
    FROM productos
    WHERE activo = true
      AND disponible_online = true
      AND id_producto <> 999
  `))
  const quoted = quoteOrder(order.items, new Map(catalogRows.map((product) => [product.id, product])), order.tipo, settings.costoEnvio ?? 0)
  if (!quoted.ok) return { status: 400, body: { error: quoted.error } }
  const lines = quoted.lines
  const total = quoted.total
  const costoEnvio = quoted.costoEnvio
  const stamp = schedule.stamp

  const day = Number(order.fecha.slice(8, 10))
  const range = getShiftIdRange(day, order.turno as ShiftId)
  if (!range) return { status: 400, body: { error: "No hay un rango de números para esa fecha." } }

  const telefono = await rememberCustomer(order)
  const token = randomBytes(32).toString("hex")
  const fechaEnvio = order.tipo === "envio" ? schedule.stamp : null

  const allocation = await allocateUniqueId({
    min: range.min,
    max: range.max,
    readTaken: async () => {
      const existing = rowsOf<{ id_pedido: number }>(await db`
        SELECT id_pedido FROM pedidos
        WHERE id_pedido BETWEEN ${range.min} AND ${range.max}
      `)
      return existing.map((row) => Number(row.id_pedido))
    },
    tryInsert: async (orderId) => {
      const queries = [
        db`
          INSERT INTO pedidos (
            id_pedido, nombre_cliente, apellido_cliente, telefono_cliente, tipo_pedido,
            id_empleado, vendedor_numero, estado, total, observaciones, hora_creacion,
            costo_envio, fecha_retiro, fecha_envio, metodo_pago, tomado_por_telefono,
            origen, token_seguimiento, estado_pago, proveedor_pago,
            calle, numero_calle, piso_cliente, departamento_cliente
          ) VALUES (
            ${orderId},
            ${order.nombre},
            ${order.apellido},
            ${telefono},
            ${order.tipo},
            ${null},
            ${null},
            ${ONLINE_STATUS},
            ${total},
            ${order.notas},
            NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires',
            ${costoEnvio},
            ${stamp},
            ${fechaEnvio},
            ${pago.metodo},
            ${false},
            ${"online"},
            ${token},
            ${pago.estado},
            ${pago.proveedor},
            ${order.calle || null},
            ${order.numero || null},
            ${order.piso},
            ${order.departamento}
          )
        `,
        ...lines.map(
          (line) => db`
            INSERT INTO detalle_pedido (
              id_pedido, id_producto, cantidad, precio, subtotal, observaciones,
              vendido_por_unidad, unidad_venta, peso_real, fecha_creacion
            ) VALUES (
              ${orderId},
              ${line.productId},
              ${line.cantidad},
              ${line.precio},
              ${line.subtotal},
              ${""},
              ${line.vendidoPorUnidad},
              ${line.unidadVenta},
              ${line.pesoReal},
              NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
            )
          `,
        ),
      ]
      await db.transaction(queries)
    },
  })

  if (!allocation.ok && allocation.reason === "range_full") {
    return {
      status: 409,
      body: { error: `El turno del ${day}/12 (${order.turno}) ya no tiene lugar. Probá con otro turno.` },
    }
  }
  if (!allocation.ok) {
    return { status: 503, body: { error: "No se pudo reservar un número de pedido. Intentá de nuevo." } }
  }

  return {
    status: 201,
    body: {
      numero: allocation.id,
      token,
      total,
      estado: ONLINE_STATUS,
    },
  }
}

export async function getPublicOrderStatus(token: string) {
  await ensureOnlineOrdersSchema()
  const db = getDatabase()
  const orders = rowsOf<{
    id_pedido: number
    estado: string
    tipo_pedido: string
    fecha_retiro: string | null
    nombre_cliente: string
    total: number | string | null
    costo_envio: number | string | null
    metodo_pago: string | null
    estado_pago: string | null
    observaciones: string | null
    calle: string | null
    numero_calle: string | null
  }>(await db`
    SELECT id_pedido, estado, tipo_pedido, fecha_retiro, nombre_cliente, total, costo_envio,
           metodo_pago, estado_pago, observaciones, calle, numero_calle
    FROM pedidos
    WHERE token_seguimiento = ${token}
      AND origen = 'online'
    LIMIT 1
  `)
  const order = orders[0]
  if (!order) return null

  const details = rowsOf<{ nombre: string; cantidad: number | string; subtotal: number | string | null; unidad_venta: string | null }>(
    await db`
      SELECT COALESCE(pr.nombre, 'Producto') AS nombre, dp.cantidad, dp.subtotal, dp.unidad_venta
      FROM detalle_pedido dp
      LEFT JOIN productos pr ON pr.id_producto = dp.id_producto
      WHERE dp.id_pedido = ${order.id_pedido}
        AND dp.id_producto IS DISTINCT FROM 999
      ORDER BY dp.id_detalle
    `,
  )

  const stamp = order.fecha_retiro ? String(order.fecha_retiro) : ""
  const hourMatch = stamp.match(/(\d{2}):(\d{2})/)
  const hour = hourMatch ? Number(hourMatch[1]) : 18
  const dateMatch = stamp.match(/(\d{4})-(\d{2})-(\d{2})/)
  const fecha = dateMatch ? `${dateMatch[3]}/${dateMatch[2]}` : ""
  const estado = customerStatus(order.estado)
  const direccion =
    order.tipo_pedido === "envio" ? [order.calle, order.numero_calle].filter(Boolean).join(" ") : ""

  return {
    numero: order.id_pedido,
    estado: order.estado,
    titulo: estado.titulo,
    detalle: estado.detalle,
    tono: estado.tono,
    tipo: order.tipo_pedido === "envio" ? "envio" : "retiro",
    fecha,
    turno: shiftLabel(hour < 14 ? "mañana" : "tarde"),
    nombre: order.nombre_cliente,
    total: Number(order.total ?? 0),
    costoEnvio: Number(order.costo_envio ?? 0),
    pago: textoPago(order.metodo_pago, order.estado_pago),
    notas: order.observaciones || "",
    direccion,
    items: details.map((item) => ({
      nombre: item.nombre,
      cantidad: Number(item.cantidad),
      subtotal: Number(item.subtotal ?? 0),
      unidad: item.unidad_venta === "kg" ? "kg" : "u",
    })),
  }
}
