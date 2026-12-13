// Database connection and query utilities
import { neon } from "@neondatabase/serverless"
import { isUniqueViolation, rowsOf } from "./db-errors"
import { clockKind } from "./stats-sql"
import { assertOrderListSql, type OrderClock } from "./orders-list"

let sql: ReturnType<typeof neon> | null = null

function getDatabase() {
  if (!sql) {
    const databaseUrl =
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.NEON_DATABASE_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.DATABASE_URL_UNPOOLED

    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL environment variable is required. Please ensure the Neon integration is properly connected in Project Settings.",
      )
    }

    try {
      sql = neon(databaseUrl)
    } catch (error) {
      console.error("Error creating database connection:", error)
      throw new Error(`Error connecting to database: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return sql
}

export { getDatabase as sql }
export { getDatabase }

// Database types
export interface Empleado {
  id?: number
  id_empleado: number
  nombre: string
  pin?: string
  rol?: string
  activo: boolean
  fecha_creacion: string
}

// Updated Produto interface to match database schema
export interface Produto {
  id_produto: number
  nome: string
  imagen?: string
  precio_unitario?: number
  tipo_precio: "unidad" | "kilo" | "porcion"
  categoria?: string
  activo: boolean
  fecha_creacion: string
  permite_venta_por_unidad?: boolean
}

export interface Pedido {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  tipo_pedido: "retiro" | "envio"
  estado: string
  total: number
  hora_creacion: string
  fecha_string?: string
  observaciones?: string
  empleado_nombre?: string
  empleado_editor_nombre?: string
  empleado_creador_nombre?: string
  detalles?: DetallePedido[]
  tomado_por_telefono?: boolean
  fecha_retiro?: string
  fecha_envio?: string
  costo_envio?: number
  metodo_pago?: string
  cliente_direccion?: string
  cliente_calle?: string
  cliente_numero_calle?: string
  cliente_piso?: string
  cliente_departamento?: string
}

export interface DetallePedido {
  id_detalle: number
  id_pedido: number
  id_producto: number
  cantidad: number
  observaciones?: string
  precio?: number
  subtotal?: number
  fecha_creacion: string
  producto_nombre?: string
  producto_tipo_precio?: string
  unidad_venta?: string // "kg" or "unidad"
  peso_real?: number // Added peso_real field for actual weight when sold by unit
  producto_precio?: number // Added producto_precio field for unit price
}

export interface Cliente {
  id: number
  nombre: string
  apellido?: string
  telefono: string
  direccion: string
  calle?: string
  numero_calle?: string
  piso?: string
  departamento?: string
  fecha_creacion: string
  fecha_actualizacion: string
}

// Database query functions
function withoutPin(row: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...row }
  delete copy.pin
  return copy
}

function asRows(result: unknown): Record<string, unknown>[] {
  return Array.isArray(result) ? (result as Record<string, unknown>[]) : []
}

export async function getEmpleados(): Promise<Empleado[]> {
  const db = getDatabase()
  const rows = asRows(await db`SELECT * FROM empleados WHERE activo = true ORDER BY nombre`)
  return rows.map((row) => withoutPin(row) as unknown as Empleado)
}

export async function getEmpleadoByPin(pin: string): Promise<Empleado | null> {
  const db = getDatabase()
  const result = asRows(await db`SELECT * FROM empleados WHERE pin = ${pin} AND activo = true LIMIT 1`)
  if (!result[0]) return null
  return withoutPin(result[0]) as unknown as Empleado
}

export async function getEmployees(): Promise<Empleado[]> {
  const db = getDatabase()
  const rows = asRows(await db`
    SELECT id_empleado as id, id_empleado, nombre, COALESCE(rol, 'tomador_pedidos') as rol
    FROM empleados
    WHERE activo = true
    ORDER BY nombre
  `)
  return rows.map((row) => withoutPin(row) as unknown as Empleado)
}

export async function createEmployee(nombre: string, pin: string, rol = "tomador_pedidos"): Promise<Empleado> {
  const db = getDatabase()
  const finalRol = rol || "tomador_pedidos"
  const result = asRows(await db`
    INSERT INTO empleados (nombre, pin, rol)
    VALUES (${nombre}, ${pin}, ${finalRol})
    RETURNING id_empleado as id, id_empleado, nombre, rol
  `)
  return result[0] as unknown as Empleado
}

export async function updateEmployee(id: number, nombre: string, pin: string | null, rol: string): Promise<Empleado> {
  const db = getDatabase()
  if (pin) {
    const result = asRows(await db`
      UPDATE empleados
      SET nombre = ${nombre}, pin = ${pin}, rol = ${rol}
      WHERE id_empleado = ${id}
      RETURNING id_empleado as id, id_empleado, nombre, rol
    `)
    return result[0] as unknown as Empleado
  }

  const result = asRows(await db`
    UPDATE empleados
    SET nombre = ${nombre}, rol = ${rol}
    WHERE id_empleado = ${id}
    RETURNING id_empleado as id, id_empleado, nombre, rol
  `)
  return result[0] as unknown as Empleado
}

export async function deleteEmployee(id: number): Promise<void> {
  const db = getDatabase()

  // This prevents foreign key constraint violations
  await db`
    UPDATE pedidos 
    SET id_empleado = NULL 
    WHERE id_empleado = ${id}
  `

  await db`
    UPDATE pedidos 
    SET id_empleado_editor = NULL 
    WHERE id_empleado_editor = ${id}
  `

  // Now we can safely delete the employee
  await db`DELETE FROM empleados WHERE id_empleado = ${id}`
}

export async function getProductos(): Promise<Produto[]> {
  try {
    const db = getDatabase()
    return await db`
      SELECT
        id_producto as id_produto,
        nombre as nome,
        imagen,
        precio_unitario,
        tipo_precio,
        categoria,
        activo,
        fecha_creacion,
        permite_venta_por_unidad
      FROM productos
      WHERE activo = true
      ORDER BY categoria, nome
    `
  } catch (error) {
    console.error("Error in getProductos:", error)
    throw new Error(`Error connecting to database: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export async function getProductosByCategoria(categoria: string): Promise<Produto[]> {
  const db = getDatabase()
  return await db`SELECT * FROM productos WHERE categoria = ${categoria} AND activo = true ORDER BY nome`
}

export async function getCategorias(): Promise<string[]> {
  try {
    const db = getDatabase()
    const result =
      await db`SELECT DISTINCT categoria FROM productos WHERE activo = true AND categoria IS NOT NULL ORDER BY categoria`
    return result.map((row) => row.categoria)
  } catch (error) {
    console.error("Error in getCategorias:", error)
    throw new Error(`Error connecting to database: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export async function getProducts(): Promise<any[]> {
  const db = getDatabase()
  return await db`
    SELECT 
      id_producto as id, 
      nombre, 
      categoria, 
      precio_unitario as precio, 
      tipo_precio,
      imagen,
      permite_venta_por_unidad
    FROM productos 
    WHERE activo = true 
    ORDER BY categoria, nombre
  `
}

export async function createProduct(
  nome: string,
  categoria: string,
  precio: number,
  tipo_precio: "porcion" | "peso" | "unidad",
  imagen: string,
  customId?: number,
  permite_venta_por_unidad?: boolean,
): Promise<Produto> {
  const db = getDatabase()

  if (customId) {
    const result = await db`
      INSERT INTO productos (id_producto, nombre, categoria, precio_unitario, tipo_precio, imagen, permite_venta_por_unidad)
      VALUES (${customId}, ${nome}, ${categoria}, ${precio}, ${tipo_precio}, ${imagen || "/placeholder.svg?height=200&width=200"}, ${permite_venta_por_unidad || false})
      RETURNING id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
    `
    return result[0]
  }

  const result = await db`
    INSERT INTO productos (nombre, categoria, precio_unitario, tipo_precio, imagen, permite_venta_por_unidad)
    VALUES (${nome}, ${categoria}, ${precio}, ${tipo_precio}, ${imagen || "/placeholder.svg?height=200&width=200"}, ${permite_venta_por_unidad || false})
    RETURNING id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
  `

  return result[0]
}

export class ProductUpdateError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "ProductUpdateError"
    this.status = status
  }
}

export async function updateProduct(
  id_produto: number,
  nome: string,
  categoria: string,
  precio: number,
  tipo_precio: string,
  imagen: string,
  newId?: number,
  permite_venta_por_unidad?: boolean,
): Promise<Produto> {
  if (!Number.isInteger(id_produto) || id_produto <= 0 || !Number.isFinite(precio) || precio <= 0) {
    throw new ProductUpdateError("El ID o el precio del producto no es válido.")
  }
  if (newId != null && (!Number.isInteger(newId) || newId <= 0)) {
    throw new ProductUpdateError("El ID nuevo tiene que ser un número entero positivo.")
  }

  const db = getDatabase()
  const permiteVenta = permite_venta_por_unidad || false

  if (newId && newId !== id_produto) {
    let inserted: unknown
    try {
      const results = await db.transaction([
        db`
          INSERT INTO productos (id_producto, nombre, categoria, precio_unitario, tipo_precio, imagen, activo, fecha_creacion, permite_venta_por_unidad)
          SELECT ${newId}, ${nome}, ${categoria}, ${precio}, ${tipo_precio}, ${imagen}, activo, fecha_creacion, ${permiteVenta}
          FROM productos
          WHERE id_producto = ${id_produto}
          RETURNING id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
        `,
        db`
          UPDATE detalle_pedido
          SET id_producto = ${newId}
          WHERE id_producto = ${id_produto}
        `,
        db`DELETE FROM productos WHERE id_producto = ${id_produto}`,
      ])
      inserted = Array.isArray(results) ? results[0] : undefined
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ProductUpdateError("Ya existe un producto con ese ID.")
      }
      throw error
    }

    const created = rowsOf<Produto>(inserted)[0]
    if (!created) {
      throw new ProductUpdateError("No se encontró el producto para actualizar.", 404)
    }
    return created
  }

  const result = await db`
    UPDATE productos 
    SET nombre = ${nome}, categoria = ${categoria}, precio_unitario = ${precio}, tipo_precio = ${tipo_precio}, imagen = ${imagen}, permite_venta_por_unidad = ${permiteVenta}
    WHERE id_producto = ${id_produto}
    RETURNING id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
  `

  const updated = rowsOf<Produto>(result)[0]
  if (!updated) {
    throw new ProductUpdateError("No se encontró el producto para actualizar.", 404)
  }
  return updated
}

export async function deleteProduct(id_produto: number): Promise<void> {
  const db = getDatabase()
  await db`UPDATE productos SET activo = false WHERE id_producto = ${id_produto}`
}

export async function createPedido(pedidoData: {
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  id_empleado: number
  id_empleado_editor?: number
  tipo_pedido?: string
  fecha_retiro?: string
  fecha_envio?: string
  costo_envio?: number
  estado: string
  observaciones?: string
  tomado_por_telefono?: boolean
  metodo_pago?: string
  calle?: string
  numero_calle?: string
  piso_cliente?: string
  departamento_cliente?: string
}): Promise<number> {
  const db = getDatabase()
  const result = await db`
    INSERT INTO pedidos (nombre_cliente, apellido_cliente, telefono_cliente, id_empleado, id_empleado_editor, tipo_pedido, fecha_retiro, fecha_envio, costo_envio, estado, observaciones, tomado_por_telefono, metodo_pago, calle, numero_calle, piso_cliente, departamento_cliente)
    VALUES (${pedidoData.nombre_cliente}, ${pedidoData.apellido_cliente || null}, ${pedidoData.telefono_cliente}, ${pedidoData.id_empleado}, ${pedidoData.id_empleado_editor || null}, ${pedidoData.tipo_pedido || null}, ${pedidoData.fecha_retiro || null}, ${pedidoData.fecha_envio || null}, ${pedidoData.costo_envio || null}, ${pedidoData.estado}, ${pedidoData.observaciones || ""}, ${pedidoData.tomado_por_telefono || false}, ${pedidoData.metodo_pago || null}, ${pedidoData.calle || null}, ${pedidoData.numero_calle || null}, ${pedidoData.piso_cliente || null}, ${pedidoData.departamento_cliente || null})
    RETURNING id_pedido
  `
  return result[0].id_pedido
}

export async function addDetallePedido(detalleData: {
  id_pedido: number
  id_producto: number
  cantidad: number
  observaciones?: string
  precio?: number
  unidad_venta?: string
  peso_real?: number
}): Promise<void> {
  const db = getDatabase()
  const subtotal = detalleData.precio ? detalleData.precio * detalleData.cantidad : null

  await db`
    INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, observaciones, precio, subtotal, unidad_venta)
    VALUES (${detalleData.id_pedido}, ${detalleData.id_producto}, ${detalleData.cantidad}, ${detalleData.observaciones || ""}, ${detalleData.precio}, ${subtotal}, ${detalleData.unidad_venta || "kg"})
  `
}

export async function getPedidosWithDetails(): Promise<any[]> {
  const db = getDatabase()

  try {
    const results = await db`
      SELECT 
        p.id_pedido,
        p.nombre_cliente,
        p.apellido_cliente,
        p.telefono_cliente,
        p.tipo_pedido,
        p.estado,
        p.total,
        p.hora_creacion,
        p.observaciones,
        p.tomado_por_telefono,
        p.fecha_retiro,
        p.fecha_envio,
        p.costo_envio,
        p.metodo_pago,
        p.id_empleado,
        p.vendedor_numero,
        p.id_empleado_editor,
        e1.nombre as empleado_nombre,
        e2.nombre as empleado_editor_nombre,
        c.direccion as cliente_direccion,
        c.calle as cliente_calle,
        c.numero_calle as cliente_numero_calle,
        c.piso as cliente_piso,
        c.departamento as cliente_departamento
      FROM pedidos p
      LEFT JOIN empleados e1 ON p.id_empleado = e1.id_empleado
      LEFT JOIN empleados e2 ON p.id_empleado_editor = e2.id_empleado
      LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
      ORDER BY p.id_pedido DESC
    `

    // Return orders with empty details array - details will be loaded on demand
    return results.map((pedido: any) => ({
      ...pedido,
      detalles: [],
    }))
  } catch (error) {
    console.error("DB: Error in getPedidosWithDetails():", error)
    throw error
  }
}

const ORDER_LIST_SELECT = `
  SELECT
    p.id_pedido,
    p.nombre_cliente,
    p.apellido_cliente,
    p.telefono_cliente,
    p.tipo_pedido,
    p.estado,
    p.total,
    p.hora_creacion,
    p.observaciones,
    p.tomado_por_telefono,
    p.fecha_retiro,
    p.fecha_envio,
    p.costo_envio,
    p.metodo_pago,
    p.id_empleado,
    p.vendedor_numero,
    p.id_empleado_editor,
    e1.nombre as empleado_nombre,
    e2.nombre as empleado_editor_nombre,
    c.direccion as cliente_direccion,
    c.calle as cliente_calle,
    c.numero_calle as cliente_numero_calle,
    c.piso as cliente_piso,
    c.departamento as cliente_departamento
  FROM pedidos p
  LEFT JOIN empleados e1 ON p.id_empleado = e1.id_empleado
  LEFT JOIN empleados e2 ON p.id_empleado_editor = e2.id_empleado
  LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
`

let orderClockPromise: Promise<OrderClock> | null = null

export function getOrderClock(): Promise<OrderClock> {
  if (!orderClockPromise) {
    orderClockPromise = loadOrderClock().catch((error) => {
      orderClockPromise = null
      throw error
    })
  }
  return orderClockPromise
}

async function loadOrderClock(): Promise<OrderClock> {
  const db = getDatabase()
  const result: unknown = await db`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'pedidos'
      AND column_name IN ('fecha_retiro', 'fecha_envio', 'hora_creacion')
  `
  const rows = Array.isArray(result) ? (result as Record<string, unknown>[]) : []
  const types = new Map(rows.map((row) => [String(row.column_name), String(row.data_type)]))
  const fecha = types.get("fecha_retiro")
  const hora = types.get("hora_creacion")
  if (!fecha || !hora) throw new Error("Faltan columnas de fecha en pedidos")
  const envio = types.get("fecha_envio")
  return {
    fecha: clockKind(fecha),
    envio: envio ? clockKind(envio) : null,
    hora: clockKind(hora),
  }
}

export async function getPedidosForList(whereSql: string, params: unknown[]): Promise<any[]> {
  assertOrderListSql(whereSql)
  const db = getDatabase()
  try {
    const result: unknown = await db.query(`${ORDER_LIST_SELECT} WHERE ${whereSql} ORDER BY p.id_pedido DESC`, params)
    const rows = Array.isArray(result) ? result : []
    return rows.map((pedido: any) => ({
      ...pedido,
      detalles: [],
    }))
  } catch (error) {
    console.error("DB: Error in getPedidosForList():", error)
    throw error
  }
}

export async function getPedidoById(id_pedido: number): Promise<Pedido | null> {
  const db = getDatabase()
  const result = await db`
  SELECT p.*,
  e.nombre as empleado_nombre,
  e_editor.nombre as empleado_editor_nombre,
  c.calle as cliente_calle,
  c.numero_calle as cliente_numero_calle,
  c.piso as cliente_piso,
  c.departamento as cliente_departamento,
  c.direccion as cliente_direccion
  FROM pedidos p
  LEFT JOIN empleados e ON p.id_empleado = e.id_empleado
  LEFT JOIN empleados e_editor ON p.id_empleado_editor = e_editor.id_empleado
  LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
  WHERE p.id_pedido = ${id_pedido}
  `
  return result[0] || null
}

export async function getDetallePedido(id_pedido: number): Promise<DetallePedido[]> {
  const db = getDatabase()
  return await db`
    SELECT dp.*, 
           pr.nombre as producto_nombre, 
           pr.tipo_precio as producto_tipo_precio,
           pr.precio_unitario as producto_precio
    FROM detalle_pedido dp
    LEFT JOIN productos pr ON dp.id_producto = pr.id_producto
    WHERE dp.id_pedido = ${id_pedido}
    ORDER BY dp.fecha_creacion
  `
}

export async function updatePedidoEstado(id_pedido: number, estado: string): Promise<void> {
  const db = getDatabase()

  const hora_completado = estado === "completado" ? new Date().toISOString() : null

  try {
    const result = await db`
      UPDATE pedidos 
      SET estado = ${estado}, hora_completado = ${hora_completado}
      WHERE id_pedido = ${id_pedido}
    `
  } catch (error) {
    console.error(`DB: Error in updatePedidoEstado:`, error)
    throw error
  }
}

export async function updateDetallePrecio(id_detalle: number, precio: number): Promise<void> {
  const db = getDatabase()
  await db`
    UPDATE detalle_pedido 
    SET precio = ${precio}, subtotal = cantidad * ${precio}
    WHERE id_detalle = ${id_detalle}
  `
}

export async function calculatePedidoTotal(id_pedido: number): Promise<void> {
  const db = getDatabase()
  await db`
    UPDATE pedidos 
    SET total = (
      SELECT COALESCE(SUM(subtotal), 0) 
      FROM detalle_pedido 
      WHERE id_pedido = ${id_pedido} AND subtotal IS NOT NULL
    )
    WHERE id_pedido = ${id_pedido}
  `
}

export async function searchCustomersByPhone(phone: string): Promise<Cliente[]> {
  const db = getDatabase()
  return await db`
    SELECT * FROM clientes 
    WHERE telefono LIKE ${`%${phone}%`} 
    ORDER BY fecha_actualizacion DESC 
    LIMIT 10
  `
}

export async function searchCustomersByName(name: string): Promise<Cliente[]> {
  const db = getDatabase()
  return await db`
    SELECT * FROM clientes 
    WHERE nombre ILIKE '%' || ${name} || '%'
       OR apellido ILIKE '%' || ${name} || '%'
       OR (nombre || ' ' || apellido) ILIKE '%' || ${name} || '%'
    ORDER BY fecha_actualizacion DESC 
    LIMIT 10
  `
}

// Una sola consulta: teléfono o nombre/apellido, con el mismo tope que antes (10 + 10).
export async function searchCustomers(query: string): Promise<Cliente[]> {
  const db = getDatabase()
  const like = `%${query}%`
  return (await db`
    (
      SELECT * FROM clientes
      WHERE telefono LIKE ${like}
      ORDER BY fecha_actualizacion DESC
      LIMIT 10
    )
    UNION
    (
      SELECT * FROM clientes
      WHERE nombre ILIKE '%' || ${query} || '%'
         OR apellido ILIKE '%' || ${query} || '%'
         OR (nombre || ' ' || apellido) ILIKE '%' || ${query} || '%'
      ORDER BY fecha_actualizacion DESC
      LIMIT 10
    )
    ORDER BY fecha_actualizacion DESC
  `) as Cliente[]
}

export async function searchCustomersByApellido(apellido: string): Promise<Cliente[]> {
  const db = getDatabase()
  return await db`
    SELECT * FROM clientes 
    WHERE apellido ILIKE '%' || ${apellido} || '%'
    ORDER BY apellido ASC, nombre ASC
    LIMIT 10
  `
}

export async function getCustomerByPhone(phone: string): Promise<Cliente | null> {
  const db = getDatabase()
  const result = await db`SELECT * FROM clientes WHERE telefono = ${phone}`
  return result[0] || null
}

// Added calle and numero_calle to update and insert
export async function createOrUpdateCustomer(customerData: {
  nombre: string
  apellido?: string
  telefono: string
  direccion: string
  calle?: string
  numero_calle?: string
  piso?: string
  departamento?: string
}): Promise<Cliente> {
  const db = getDatabase()

  const fullName = customerData.apellido
    ? `${customerData.nombre} ${customerData.apellido}`.trim()
    : customerData.nombre

  // Try to update existing customer first
  const existing = await getCustomerByPhone(customerData.telefono)

  if (existing) {
    const result = await db`
      UPDATE clientes 
      SET nombre = ${customerData.nombre}, 
          apellido = ${customerData.apellido || null},
          direccion = ${customerData.direccion || ""}, 
          calle = ${customerData.calle || null},
          numero_calle = ${customerData.numero_calle || null},
          piso = ${customerData.piso || null},
          departamento = ${customerData.departamento || null},
          fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE telefono = ${customerData.telefono}
      RETURNING *
    `
    return result[0]
  } else {
    const result = await db`
      INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
      VALUES (${customerData.nombre}, ${customerData.apellido || null}, ${customerData.telefono}, ${customerData.direccion || ""}, ${customerData.calle || null}, ${customerData.numero_calle || null}, ${customerData.piso || null}, ${customerData.departamento || null})
      RETURNING *
    `
    return result[0]
  }
}

export async function updateCustomer(
  id: number,
  customerData: {
    nombre: string
    apellido?: string
    telefono: string
    direccion: string
    calle?: string
    numero_calle?: string
    piso?: string
    departamento?: string
  },
): Promise<Cliente> {
  const db = getDatabase()

  const result = await db`
    UPDATE clientes 
    SET nombre = ${customerData.nombre}, 
        apellido = ${customerData.apellido || null},
        telefono = ${customerData.telefono}, 
        direccion = ${customerData.direccion || ""}, 
        calle = ${customerData.calle || null},
        numero_calle = ${customerData.numero_calle || null},
        piso = ${customerData.piso || null},
        departamento = ${customerData.departamento || null},
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id = ${id}
    RETURNING *
  `
  return result[0]
}

export async function deleteCustomer(id: number): Promise<void> {
  const db = getDatabase()
  await db`DELETE FROM clientes WHERE id = ${id}`
}

export async function generatePrintableTicket(id_pedido: number): Promise<string> {
  const pedido = await getPedidoById(id_pedido)
  const detalles = await getDetallePedido(id_pedido)

  if (!pedido) return ""

  const fecha = new Date(pedido.hora_creacion).toLocaleDateString("es-ES")
  const tipoLetra = pedido.tipo_pedido === "envio" ? "E" : "R"

  let ticket = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    @page { margin: 0; size: 58mm auto; }
    body {
      width: 220px;
      margin: 0 auto;
      padding: 10px 5px;
      font-family: 'Courier New', monospace;
      font-size: 11px;
      line-height: 1.3;
      background: white;
    }
    .tipo-pedido {
      font-size: 120px;
      font-weight: bold;
      text-align: center;
      line-height: 1;
      margin: 0 0 10px 0;
    }
    .header {
      text-align: center;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .empresa {
      font-size: 18px;
      letter-spacing: 2px;
      margin-bottom: 2px;
    }
    .info {
      font-size: 10px;
      margin: 1px 0;
    }
    .separator {
      border-top: 1px solid #000;
      margin: 8px 0;
    }
    .fecha-ticket {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      margin: 5px 0;
    }
    .productos {
      margin: 8px 0;
    }
    .producto-item {
      display: flex;
      justify-content: space-between;
      margin: 3px 0;
    }
    .total {
      font-size: 14px;
      font-weight: bold;
      text-align: left;
      margin: 8px 0;
      display: flex;
      justify-content: space-between;
    }
    .pago {
      margin: 5px 0;
      font-size: 10px;
    }
    .gracias {
      text-align: center;
      margin-top: 10px;
      font-size: 11px;
    }
    @media print {
      body { padding: 5px; }
    }
  </style>
</head>
<body>
  <div class="tipo-pedido">${tipoLetra}</div>

  <div class="header">
    <div class="empresa">LA PECOSA</div>
    <div class="info">Rotisería & Comidas Rápidas</div>
    <div class="info">CUIT: 30-67117475-1</div>
    <div class="info">MEJICO 569</div>
  </div>

  <div class="separator"></div>

  <div class="fecha-ticket">
    <span>Fecha: ${fecha}</span>
    <span>Ticket Nº: ${String(id_pedido).padStart(6, "0")}</span>
  </div>

  <div class="separator"></div>

  <div class="productos">
`

  detalles.forEach((item) => {
    const precio = Number(item.precio || 0)
    const subtotal = Number(item.subtotal || 0)
    ticket += `    <div class="producto-item">
      <span>${item.cantidad} ${item.producto_nombre}</span>
      <span>$${subtotal.toFixed(0)}</span>
    </div>\n`
  })

  ticket += `  </div>

  <div class="separator"></div>

  <div class="total">
    <span>TOTAL</span>
    <span>$${Number(pedido.total || 0).toFixed(0)}</span>
  </div>

  <div class="separator"></div>

  <div class="pago">Pago: Efectivo</div>

  <div class="gracias">¡Gracias por su compra!</div>
</body>
</html>
`

  return ticket
}

export async function getPedidos(): Promise<Pedido[]> {
  const db = getDatabase()

  try {
    const result = await db`
      SELECT p.*, 
             c.nombre as nombre_cliente,
             c.apellido as apellido_cliente,
             c.telefono as telefono_cliente,
             e1.nombre as empleado_nombre,
             e2.nombre as empleado_editor_nombre,
             to_char(p.hora_creacion, 'YYYY-MM-DD HH24:MI:SS') as fecha_string
      FROM pedidos p 
      LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
      LEFT JOIN empleados e1 ON p.id_empleado = e1.id_empleado 
      LEFT JOIN empleados e2 ON p.id_empleado_editor = e2.id_empleado
      ORDER BY p.id_pedido DESC
    `

    return result
  } catch (error) {
    console.error("DB: Error in getPedidos():", error)
    console.error("DB: Error details:", error instanceof Error ? error.message : "Unknown error")
    throw error
  }
}

export async function getPedidoWithDetails(idPedido: number): Promise<{ order: any; details: any[] } | null> {
  const db = getDatabase()

  try {
    const orderResult = await db`
      SELECT 
        p.*,
        e1.nombre as empleado_nombre,
        e2.nombre as empleado_editor_nombre,
        c.direccion as cliente_direccion,
        c.calle as cliente_calle,
        c.numero_calle as cliente_numero_calle,
        c.piso as cliente_piso,
        c.departamento as cliente_departamento
      FROM pedidos p
      LEFT JOIN empleados e1 ON p.id_empleado = e1.id_empleado
      LEFT JOIN empleados e2 ON p.id_empleado_editor = e2.id_empleado
      LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
      WHERE p.id_pedido = ${idPedido}
    `

    if (orderResult.length === 0) {
      return null
    }

    const order = orderResult[0]

    const detailsResult = await db`
      SELECT 
        dp.*,
        pr.nombre as producto_nombre,
        pr.categoria,
        pr.tipo_precio,
        pr.precio_unitario,
        pr.permite_venta_por_unidad
      FROM detalle_pedido dp
      LEFT JOIN productos pr ON dp.id_producto = pr.id_producto
      WHERE dp.id_pedido = ${idPedido}
      ORDER BY dp.id_detalle
    `

    const details = detailsResult.map((d: any) => ({
      id_detalle: d.id_detalle,
      id_pedido: d.id_pedido,
      id_producto: d.id_producto,
      cantidad: d.cantidad,
      precio: d.precio,
      subtotal: d.subtotal,
      observaciones: d.observaciones,
      unidad_venta: d.unidad_venta,
      peso_real: d.peso_real,
      vendido_por_unidad: d.vendido_por_unidad,
      producto_nombre: d.producto_nombre,
      categoria: d.categoria,
      tipo_precio: d.tipo_precio,
      precio_unitario: d.precio_unitario,
      permite_venta_por_unidad: d.permite_venta_por_unidad,
      fecha_creacion: d.fecha_creacion,
    }))

    return { order, details }
  } catch (error) {
    console.error("DB: Error in getPedidoWithDetails():", error)
    throw error
  }
}

export async function deletePedido(id_pedido: number): Promise<void> {
  const db = getDatabase()

  // First delete order details
  await db`DELETE FROM detalle_pedido WHERE id_pedido = ${id_pedido}`

  // Then delete the order
  const result = await db`DELETE FROM pedidos WHERE id_pedido = ${id_pedido}`
}

export async function getPedidosByDate(date: string): Promise<any[]> {
  const db = getDatabase()

  try {

    const result = await db`
      SELECT 
        p.id_pedido,
        p.nombre_cliente,
        p.apellido_cliente,
        p.telefono_cliente,
        p.id_empleado,
        p.id_empleado_editor,
        p.tipo_pedido,
        p.fecha_retiro,
        p.hora_creacion,
        p.estado,
        p.observaciones,
        COALESCE(
          json_agg(
            json_build_object(
              'producto_nombre', pr.nombre,
              'cantidad', dp.cantidad,
              'tipo_precio', pr.tipo_precio,
              'observaciones', dp.observaciones,
              'id_producto', dp.id_producto,
              'unidad_venta', dp.unidad_venta,
              'peso_real', dp.peso_real,
              'categoria', pr.categoria
            ) ORDER BY dp.fecha_creacion
          ) FILTER (WHERE dp.id_detalle IS NOT NULL AND dp.id_producto != 999),
          '[]'
        ) as items
      FROM pedidos p
      LEFT JOIN detalle_pedido dp ON p.id_pedido = dp.id_pedido
      LEFT JOIN productos pr ON dp.id_producto = pr.id_producto
      WHERE DATE(COALESCE(p.fecha_retiro, p.hora_creacion)) = ${date}
        AND p.estado NOT IN ('cancelado', 'Cancelado', 'completado', 'Completado')
      GROUP BY p.id_pedido, p.nombre_cliente, p.apellido_cliente, p.telefono_cliente
      ORDER BY COALESCE(p.fecha_retiro, p.hora_creacion) DESC
    `

    const retiroCount = result.filter((r: any) => r.tipo_pedido === "retiro").length
    const envioCount = result.filter((r: any) => r.tipo_pedido === "envio").length

    if (result.length > 0) {

    }

    return result.map((row: any) => {
      let items = row.items
      if (typeof items === "string") {
        try {
          items = JSON.parse(items)
        } catch (e) {
          items = []
        }
      }

      return {
        id_pedido: row.id_pedido,
        nombre_cliente: row.nombre_cliente,
        apellido_cliente: row.apellido_cliente,
        telefono_cliente: row.telefono_cliente,
        id_empleado: row.id_empleado,
        id_empleado_editor: row.id_empleado_editor,
        tipo_pedido: row.tipo_pedido,
        fecha_retiro: row.fecha_retiro,
        hora_creacion: row.hora_creacion,
        estado: row.estado,
        observaciones: row.observaciones,
        items: items || [],
      }
    })
  } catch (error) {
    console.error("Error in getPedidosByDate:", error)
    throw error
  }
}

export async function getAllCustomers(): Promise<Cliente[]> {
  const db = getDatabase()
  try {
    const customers = await db`
      SELECT * FROM clientes 
      ORDER BY fecha_actualizacion DESC 
      LIMIT 100
    `
    return customers
  } catch (error) {
    console.error("Error fetching customers:", error)
    throw error
  }
}
