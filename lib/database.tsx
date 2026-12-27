// Database connection and query utilities
import { neon } from "@neondatabase/serverless"
import { asClientTextTrimmed, clientMatchesSearch, normalizeStoredNombre, tokenizeSearchQuery } from "./client-fields"
import { withDbRetry } from "./db-retry"
import { getDeliveryTimestampText } from "./delivery-date"
import { ensureOrderSafetySchema } from "./order-safety"

interface DatabaseClient {
  (strings: TemplateStringsArray, ...values: unknown[]): Promise<any[]>
  query(queryWithPlaceholders: string, params?: unknown[]): Promise<any[]>
  transaction(queries: Promise<any>[]): Promise<any>
}

const CLIENT_SEARCH_COLUMNS = [
  "nombre",
  "apellido",
  "telefono",
  "direccion",
  "calle",
  "numero_calle",
  "piso",
  "departamento",
] as const

const SQL_FOLD_FROM = "áàäâãåéèëêíìïîóòöôõúùüûñçýÿ"
const SQL_FOLD_TO = "aaaaaaeeeeiiiiooooouuuuncyy"

function foldSqlColumn(column: (typeof CLIENT_SEARCH_COLUMNS)[number]): string {
  return `translate(lower(coalesce(${column}::text, '')), '${SQL_FOLD_FROM}', '${SQL_FOLD_TO}')`
}

function escapeLikePattern(token: string): string {
  return token.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

let sql: DatabaseClient | null = null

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
      sql = neon(databaseUrl) as unknown as DatabaseClient
    } catch (error) {
      console.error("[v0] Error creating database connection:", error)
      throw new Error(`Error connecting to database: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return sql
}

export { getDatabase as sql }
export { getDatabase }

// Database types
export interface Empleado {
  id_empleado: number
  id?: number
  nome?: string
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
  precio_unitario?: number | string
  tipo_precio: "unidad" | "kilo" | "peso" | "porcion"
  categoria?: string
  activo: boolean
  fecha_creacion: string
  permite_venta_por_unidad?: boolean
  disponible?: boolean
}

export interface Pedido {
  id_pedido: number
  id_cliente?: number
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
  direccion_cliente?: string
  fecha?: string
  fecha_pedido?: string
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
  vendido_por_unidad?: boolean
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
export async function getEmpleados(): Promise<Empleado[]> {
  const db = getDatabase()
  return await db`SELECT * FROM empleados WHERE activo = true ORDER BY nombre`
}

export async function getEmpleadoByPin(pin: string): Promise<Empleado | null> {
  const db = getDatabase()
  const result = await db`SELECT * FROM empleados WHERE pin = ${pin} AND activo = true`
  return result[0] || null
}

export async function getEmployees(): Promise<Empleado[]> {
  const db = getDatabase()
  return await db`SELECT id_empleado as id, nombre, pin, COALESCE(rol, 'tomador_pedidos') as rol FROM empleados WHERE activo = true ORDER BY nombre`
}

export async function createEmployee(nombre: string, pin: string, rol = "tomador_pedidos"): Promise<Empleado> {
  const db = getDatabase()
  const finalRol = rol || "tomador_pedidos"
  const result = await db`
    INSERT INTO empleados (nombre, pin, rol)
    VALUES (${nombre}, ${pin}, ${finalRol})
    RETURNING id_empleado as id, nombre, pin, rol
  `
  return result[0]
}

export async function updateEmployee(id: number, nombre: string, pin: string, rol: string): Promise<Empleado> {
  const db = getDatabase()
  const result = await db`
    UPDATE empleados 
    SET nombre = ${nombre}, pin = ${pin}, rol = ${rol}
    WHERE id_empleado = ${id}
    RETURNING id_empleado as id, nombre, pin, rol
  `
  return result[0]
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
    return await withDbRetry(
      () => db`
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
    `,
    )
  } catch (error) {
    console.error("[v0] Error in getProductos:", error)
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
    const result = await withDbRetry(
      () => db`SELECT DISTINCT categoria FROM productos WHERE activo = true AND categoria IS NOT NULL ORDER BY categoria`,
    )
    return result.map((row) => row.categoria)
  } catch (error) {
    console.error("[v0] Error in getCategorias:", error)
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

export async function updateProduct(
  id_produto: number,
  nome: string,
  categoria: string,
  precio: number,
  tipo_precio: "porcion" | "peso" | "unidad",
  imagen: string,
  newId?: number,
  permite_venta_por_unidad?: boolean,
): Promise<Produto> {
  const db = getDatabase()

  console.log("[v0] updateProduct called with:", { id_produto, nome, categoria, precio, newId })

  if (newId && newId !== id_produto) {
    await db.transaction([
      db`
        INSERT INTO productos (id_producto, nombre, categoria, precio_unitario, tipo_precio, imagen, activo, fecha_creacion, permite_venta_por_unidad)
        SELECT ${newId}, nombre, categoria, precio_unitario, tipo_precio, imagen, activo, fecha_creacion, permite_venta_por_unidad
        FROM productos
        WHERE id_producto = ${id_produto}
      `,
      db`
        UPDATE productos
        SET nombre = ${nome}, categoria = ${categoria}, precio_unitario = ${precio}, tipo_precio = ${tipo_precio}, imagen = ${imagen}, permite_venta_por_unidad = ${permite_venta_por_unidad || false}
        WHERE id_producto = ${newId}
      `,
      db`
        UPDATE detalle_pedido
        SET id_producto = ${newId}
        WHERE id_producto = ${id_produto}
      `,
      db`DELETE FROM productos WHERE id_producto = ${id_produto}`,
    ])

    const result = await db`
      SELECT id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
      FROM productos
      WHERE id_producto = ${newId}
    `

    console.log("[v0] Product updated with new ID:", result[0])
    return result[0]
  }

  const result = await db`
    UPDATE productos 
    SET nombre = ${nome}, categoria = ${categoria}, precio_unitario = ${precio}, tipo_precio = ${tipo_precio}, imagen = ${imagen}, permite_venta_por_unidad = ${permite_venta_por_unidad || false}
    WHERE id_producto = ${id_produto}
    RETURNING id_producto as id_produto, nombre as nome, categoria, precio_unitario as precio, tipo_precio, imagen, permite_venta_por_unidad
  `

  console.log("[v0] Product updated:", result[0])
  return result[0]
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
  const nombreCliente = normalizeStoredNombre(pedidoData.nombre_cliente)
  const apellidoCliente = asClientTextTrimmed(pedidoData.apellido_cliente)
  const result = await db`
    INSERT INTO pedidos (nombre_cliente, apellido_cliente, telefono_cliente, id_empleado, id_empleado_editor, tipo_pedido, fecha_retiro, fecha_envio, costo_envio, estado, observaciones, tomado_por_telefono, metodo_pago, calle, numero_calle, piso_cliente, departamento_cliente)
    VALUES (${nombreCliente}, ${apellidoCliente || null}, ${pedidoData.telefono_cliente}, ${pedidoData.id_empleado}, ${pedidoData.id_empleado_editor || null}, ${pedidoData.tipo_pedido || null}, ${pedidoData.fecha_retiro || null}, ${pedidoData.fecha_envio || null}, ${pedidoData.costo_envio || null}, ${pedidoData.estado}, ${pedidoData.observaciones || ""}, ${pedidoData.tomado_por_telefono || false}, ${pedidoData.metodo_pago || null}, ${pedidoData.calle || null}, ${pedidoData.numero_calle || null}, ${pedidoData.piso_cliente || null}, ${pedidoData.departamento_cliente || null})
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
  await ensureOrderSafetySchema()
  const db = getDatabase()

  try {
    const results = await db`
      SELECT 
        p.id_pedido,
        p.id_cliente,
        p.nombre_cliente as nombre_cliente,
        p.apellido_cliente as apellido_cliente,
        p.telefono_cliente as telefono_cliente,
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
      LEFT JOIN clientes c ON p.id_cliente = c.id
      WHERE p.eliminado_en IS NULL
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

export async function getPedidoById(id_pedido: number): Promise<Pedido | null> {
  const db = getDatabase()
  const result = await db`
  SELECT p.*,
  p.xmin::text as version,
  p.nombre_cliente as nombre_cliente,
  p.apellido_cliente as apellido_cliente,
  p.telefono_cliente as telefono_cliente,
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
  LEFT JOIN clientes c ON p.id_cliente = c.id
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
  await ensureOrderSafetySchema()
  const db = getDatabase()

  const hora_completado = estado?.toLowerCase() === "completado" ? new Date().toISOString() : null

  try {
    await db`
      WITH antes AS (
        SELECT id_pedido, estado
        FROM pedidos
        WHERE id_pedido = ${id_pedido} AND eliminado_en IS NULL
      ),
      updated AS (
        UPDATE pedidos
        SET estado = ${estado}, hora_completado = ${hora_completado}
        WHERE id_pedido IN (SELECT id_pedido FROM antes)
        RETURNING id_pedido, estado
      ),
      audited AS (
        INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, datos_despues, resumen)
        SELECT u.id_pedido, 'estado',
               jsonb_build_object('estado', a.estado),
               jsonb_build_object('estado', u.estado),
               'estado ' || COALESCE(a.estado, '') || ' → ' || COALESCE(u.estado, '')
        FROM antes a
        JOIN updated u ON u.id_pedido = a.id_pedido
        RETURNING id
      )
      SELECT id_pedido FROM updated
    `
  } catch (error) {
    console.error(`DB: Error in updatePedidoEstado:`, error)
    throw error
  }
}

export async function updatePedidosEstado(
  orderIds: number[],
  estado: string,
  editor?: { id?: number | null; nombre?: string | null },
): Promise<number> {
  if (orderIds.length === 0) return 0

  await ensureOrderSafetySchema()
  const db = getDatabase()
  const hora_completado = estado?.toLowerCase() === "completado" ? new Date().toISOString() : null
  const editorId = editor?.id ?? null
  const editorName = editor?.nombre ?? null

  try {
    const rows = await db`
      WITH antes AS (
        SELECT id_pedido, estado
        FROM pedidos
        WHERE id_pedido = ANY(${orderIds}::int[])
          AND eliminado_en IS NULL
      ),
      updated AS (
        UPDATE pedidos
        SET estado = ${estado},
            hora_completado = ${hora_completado},
            id_empleado_editor = COALESCE(${editorId}::int, id_empleado_editor),
            nombre_empleado_editor = COALESCE(${editorName}::text, nombre_empleado_editor)
        WHERE id_pedido IN (SELECT id_pedido FROM antes)
          AND eliminado_en IS NULL
        RETURNING id_pedido, estado
      ),
      audited AS (
        INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, datos_despues, resumen)
        SELECT u.id_pedido, 'estado',
               jsonb_build_object('estado', a.estado),
               jsonb_build_object('estado', u.estado),
               'estado ' || COALESCE(a.estado, '') || ' → ' || COALESCE(u.estado, '')
        FROM antes a
        JOIN updated u ON u.id_pedido = a.id_pedido
        RETURNING id
      )
      SELECT COUNT(*)::int AS count FROM updated
    `
    return Number(rows[0]?.count || 0)
  } catch (error) {
    console.error(`DB: Error in updatePedidosEstado:`, error)
    throw error
  }
}

export async function updateDetallePrecio(id_detalle: number, precio: number): Promise<void> {
  const db = getDatabase()
  await db`
    UPDATE detalle_pedido 
    SET precio = ${precio}::numeric, subtotal = cantidad * ${precio}::numeric
    WHERE id_detalle = ${id_detalle}::int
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
    ) + CASE
      WHEN EXISTS (
        SELECT 1 FROM detalle_pedido
        WHERE id_pedido = ${id_pedido} AND id_producto = 999
      ) THEN 0
      ELSE COALESCE(costo_envio, 0)
    END
    WHERE id_pedido = ${id_pedido}
  `
}

export async function searchCustomersByPhone(phone: string, exact = false): Promise<Cliente[]> {
  const db = getDatabase()
  if (exact) {
    return await db`
      SELECT * FROM clientes
      WHERE telefono = ${phone}
      ORDER BY fecha_actualizacion DESC
      LIMIT 10
    `
  }
  return await db`
    SELECT * FROM clientes 
    WHERE telefono LIKE ${`%${phone}%`} 
    ORDER BY fecha_actualizacion DESC 
    LIMIT 10
  `
}

export async function searchCustomersByName(name: string): Promise<Cliente[]> {
  const tokens = tokenizeSearchQuery(name).map(escapeLikePattern)
  if (tokens.length === 0) return []

  const db = getDatabase()
  const tokenClauses = tokens.map((_, index) => {
    const placeholder = `$${index + 1}`
    const fieldMatches = CLIENT_SEARCH_COLUMNS.map(
      (column) => `${foldSqlColumn(column)} LIKE '%' || ${placeholder} || '%' ESCAPE '\\'`,
    ).join(" OR ")
    return `(${fieldMatches})`
  })

  const rows = (await db.query(
    `
      SELECT * FROM clientes
      WHERE ${tokenClauses.join(" AND ")}
      ORDER BY fecha_actualizacion DESC
      LIMIT 10
    `,
    tokens,
  )) as Cliente[]

  return rows.filter((client) => clientMatchesSearch(client, name))
}

// Added function to search customers by apellido
export async function searchCustomersByApellido(apellido: string): Promise<Cliente[]> {
  const db = getDatabase()
  return await db`
    SELECT * FROM clientes 
    WHERE apellido ILIKE '%' || ${apellido}::text || '%'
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

  const nombre = normalizeStoredNombre(customerData.nombre)
  const apellido = asClientTextTrimmed(customerData.apellido)

  // Try to update existing customer first
  const existing = await getCustomerByPhone(customerData.telefono)

  if (existing) {
    const result = await db`
      UPDATE clientes 
      SET nombre = COALESCE(NULLIF(${nombre}::text, ''), clientes.nombre),
          apellido = COALESCE(NULLIF(${apellido}::text, ''), clientes.apellido),
          direccion = COALESCE(NULLIF(${customerData.direccion || ""}::text, ''), clientes.direccion),
          calle = COALESCE(NULLIF(${customerData.calle || ""}::text, ''), clientes.calle),
          numero_calle = COALESCE(NULLIF(${customerData.numero_calle || ""}::text, ''), clientes.numero_calle),
          piso = COALESCE(NULLIF(${customerData.piso || ""}::text, ''), clientes.piso),
          departamento = COALESCE(NULLIF(${customerData.departamento || ""}::text, ''), clientes.departamento),
          fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE telefono = ${customerData.telefono}
      RETURNING *
    `
    return result[0]
  } else {
    const result = await db`
      INSERT INTO clientes (nombre, apellido, telefono, direccion, calle, numero_calle, piso, departamento)
      VALUES (${nombre}, ${apellido || null}, ${customerData.telefono}, ${customerData.direccion || ""}, ${customerData.calle || null}, ${customerData.numero_calle || null}, ${customerData.piso || null}, ${customerData.departamento || null})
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

  const nombre = normalizeStoredNombre(customerData.nombre)
  const apellido = asClientTextTrimmed(customerData.apellido)

  const result = await db`
    UPDATE clientes 
    SET nombre = ${nombre}, 
        apellido = ${apellido || null},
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
  await ensureOrderSafetySchema()
  const db = getDatabase()

  try {
    const result = await db`
      SELECT p.*, 
             COALESCE(c.nombre, p.nombre_cliente) as nombre_cliente,
             COALESCE(c.apellido, p.apellido_cliente) as apellido_cliente,
             COALESCE(c.telefono, p.telefono_cliente) as telefono_cliente,
             e1.nombre as empleado_nombre,
             e2.nombre as empleado_editor_nombre,
             to_char(p.hora_creacion, 'YYYY-MM-DD HH24:MI:SS') as fecha_string
      FROM pedidos p 
      LEFT JOIN clientes c ON p.id_cliente = c.id
      LEFT JOIN empleados e1 ON p.id_empleado = e1.id_empleado 
      LEFT JOIN empleados e2 ON p.id_empleado_editor = e2.id_empleado
      WHERE p.eliminado_en IS NULL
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
        p.xmin::text as version,
        p.nombre_cliente as nombre_cliente,
        p.apellido_cliente as apellido_cliente,
        p.telefono_cliente as telefono_cliente,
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
      LEFT JOIN clientes c ON p.id_cliente = c.id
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

export async function deletePedido(id_pedido: number): Promise<boolean> {
  await ensureOrderSafetySchema()
  const db = getDatabase()
  const rows = await db`
    WITH antes AS (
      SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente
      FROM pedidos
      WHERE id_pedido = ${id_pedido} AND eliminado_en IS NULL
    ),
    updated AS (
      UPDATE pedidos
      SET eliminado_en = NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires'
      WHERE id_pedido = ${id_pedido} AND eliminado_en IS NULL
      RETURNING id_pedido
    ),
    audited AS (
      INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, resumen)
      SELECT a.id_pedido, 'eliminado',
             jsonb_build_object(
               'estado', a.estado,
               'total', a.total,
               'nombre_cliente', a.nombre_cliente,
               'apellido_cliente', a.apellido_cliente
             ),
             'Enviado a la papelera. El número se conserva para poder restaurarlo.'
      FROM antes a
      JOIN updated u ON u.id_pedido = a.id_pedido
      RETURNING id
    )
    SELECT id_pedido FROM updated
  `
  return rows.length > 0
}

export async function restorePedido(id_pedido: number): Promise<boolean> {
  await ensureOrderSafetySchema()
  const db = getDatabase()
  const rows = await db`
    WITH antes AS (
      SELECT id_pedido, estado, total, nombre_cliente, apellido_cliente, eliminado_en
      FROM pedidos
      WHERE id_pedido = ${id_pedido} AND eliminado_en IS NOT NULL
    ),
    updated AS (
      UPDATE pedidos
      SET eliminado_en = NULL
      WHERE id_pedido = ${id_pedido} AND eliminado_en IS NOT NULL
      RETURNING id_pedido
    ),
    audited AS (
      INSERT INTO auditoria_pedidos (id_pedido, accion, datos_antes, resumen)
      SELECT a.id_pedido, 'restaurado',
             jsonb_build_object('estado', a.estado, 'total', a.total, 'eliminado_en', a.eliminado_en),
             'Restaurado desde la papelera con el mismo número'
      FROM antes a
      JOIN updated u ON u.id_pedido = a.id_pedido
      RETURNING id
    )
    SELECT id_pedido FROM updated
  `
  return rows.length > 0
}

export async function getPedidosEliminados(): Promise<any[]> {
  await ensureOrderSafetySchema()
  const db = getDatabase()
  return await db`
    SELECT id_pedido, eliminado_en, nombre_cliente, apellido_cliente, total, estado, tipo_pedido
    FROM pedidos
    WHERE eliminado_en IS NOT NULL
    ORDER BY eliminado_en DESC, id_pedido DESC
  `
}

export async function getAuditoriaPedido(id_pedido: number): Promise<any[]> {
  await ensureOrderSafetySchema()
  const db = getDatabase()
  return await db`
    SELECT id, id_pedido, accion, datos_antes, datos_despues, resumen, fecha
    FROM auditoria_pedidos
    WHERE id_pedido = ${id_pedido}
    ORDER BY fecha DESC, id DESC
  `
}

export async function getPedidosByDate(date: string): Promise<any[]> {
  await ensureOrderSafetySchema()
  const db = getDatabase()

  try {
    console.log("[v0] getPedidosByDate called with date:", date)

    const result = await db`
      SELECT 
        p.id_pedido,
        p.nombre_cliente as nombre_cliente,
        p.apellido_cliente as apellido_cliente,
        p.telefono_cliente as telefono_cliente,
        p.id_empleado,
        p.id_empleado_editor,
        p.tipo_pedido,
        p.fecha_retiro,
        p.fecha_envio,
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
              'vendido_por_unidad', dp.vendido_por_unidad,
              'peso_real', dp.peso_real,
              'categoria', pr.categoria
            ) ORDER BY dp.fecha_creacion
          ) FILTER (WHERE dp.id_detalle IS NOT NULL AND dp.id_producto != 999),
          '[]'
        ) as items
      FROM pedidos p
      LEFT JOIN clientes c ON p.id_cliente = c.id
      LEFT JOIN detalle_pedido dp ON p.id_pedido = dp.id_pedido
      LEFT JOIN productos pr ON dp.id_producto = pr.id_producto
      WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}::text
        AND LOWER(p.estado) <> 'cancelado'
        AND p.eliminado_en IS NULL
      GROUP BY p.id_pedido, p.nombre_cliente, p.apellido_cliente, p.telefono_cliente, c.id, c.nombre, c.apellido, c.telefono
      ORDER BY COALESCE(p.fecha_retiro, p.fecha_envio, p.hora_creacion) DESC
    `

    console.log("[v0] Query returned rows:", result.length)

    const retiroCount = result.filter((r: any) => r.tipo_pedido === "retiro").length
    const envioCount = result.filter((r: any) => r.tipo_pedido === "envio").length
    console.log(`[v0] Orders by type - Retiro: ${retiroCount}, Envio: ${envioCount}`)

    if (result.length > 0) {
      console.log("[v0] First order raw data:", JSON.stringify(result[0], null, 2))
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

      console.log(
        `[v0] Order #${row.id_pedido} - tipo: ${row.tipo_pedido}, items count:`,
        Array.isArray(items) ? items.length : 0,
      )

      return {
        id_pedido: row.id_pedido,
        nombre_cliente: row.nombre_cliente,
        apellido_cliente: row.apellido_cliente,
        telefono_cliente: row.telefono_cliente,
        id_empleado: row.id_empleado,
        id_empleado_editor: row.id_empleado_editor,
        tipo_pedido: row.tipo_pedido,
        // Neon devuelve `timestamp` como Date. Se serializa la hora de pared,
        // no el ISO UTC, para que el turno no se corra tres horas.
        fecha_retiro: getDeliveryTimestampText(row.fecha_retiro),
        fecha_envio: getDeliveryTimestampText(row.fecha_envio),
        hora_creacion: row.hora_creacion,
        estado: row.estado,
        observaciones: row.observaciones,
        items: items || [],
      }
    })
  } catch (error) {
    console.error("[v0] Error in getPedidosByDate:", error)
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
