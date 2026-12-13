import { getDatabase } from "@/lib/database"
import {
  customerLabel,
  eachDate,
  escapeLike,
  maskPhone,
  rangeBounds,
  type Turno,
} from "@/lib/stats-format"
import { clockKind, momentSql, rangeSql, shiftSql, type ClockKind } from "@/lib/stats-sql"

type ClockSchema = { fecha: ClockKind; hora: ClockKind }

let schemaPromise: Promise<ClockSchema> | null = null

async function clockSchema(): Promise<ClockSchema> {
  if (!schemaPromise) {
    schemaPromise = loadClockSchema().catch((error) => {
      schemaPromise = null
      throw error
    })
  }
  return schemaPromise
}

async function loadClockSchema(): Promise<ClockSchema> {
  const db = getDatabase()
  const result: unknown = await db`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'pedidos'
      AND column_name IN ('fecha_retiro', 'hora_creacion')
  `
  const rows = asRows(result)
  const types = new Map(rows.map((row) => [String(row.column_name), String(row.data_type)]))
  const fecha = types.get("fecha_retiro")
  const hora = types.get("hora_creacion")
  if (!fecha || !hora) throw new Error("Faltan columnas de fecha en pedidos")
  return { fecha: clockKind(fecha), hora: clockKind(hora) }
}

function asRows(result: unknown): Record<string, unknown>[] {
  return Array.isArray(result) ? (result as Record<string, unknown>[]) : []
}

async function query(text: string, params: unknown[]): Promise<Record<string, unknown>[]> {
  const db = getDatabase()
  const result: unknown = await db.query(text, params)
  return asRows(result)
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function money(value: unknown): number {
  return Math.round(num(value) * 100) / 100
}

function whole(value: unknown): number {
  return Math.round(num(value))
}

function text(value: unknown): string {
  return value == null ? "" : String(value)
}

export type StatsQuery = {
  from: string
  to: string
  turno: Turno | null
}

export type DayPoint = {
  fecha: string
  manana: number
  tarde: number
  pedidosManana: number
  pedidosTarde: number
}

export type TurnoPoint = { turno: Turno; pedidos: number; ventas: number }
export type TipoPoint = { tipo: "retiro" | "envio" | "otro"; pedidos: number; ventas: number }
export type HourPoint = { hora: number; pedidos: number; ventas: number }
export type ProductPoint = { id: number; nombre: string; unidad: string; cantidad: number; ventas: number }
export type CustomerPoint = { nombre: string; telefono: string; pedidos: number; ventas: number; ultima: string }

export type StatsReport = {
  desde: string
  hasta: string
  turno: Turno | "todos"
  zona: "America/Argentina/Cordoba"
  resumen: { pedidos: number; ventas: number; ticketPromedio: number }
  porDia: DayPoint[]
  porTurno: TurnoPoint[]
  porTipo: TipoPoint[]
  porHora: HourPoint[]
  topCantidad: ProductPoint[]
  topVentas: ProductPoint[]
  clientes: CustomerPoint[]
}

type RawDay = { fecha: string; turno: Turno; pedidos: number; ventas: number }

export async function getStats(filters: StatsQuery): Promise<StatsReport> {
  const schema = await clockSchema()
  const moment = momentSql(schema.fecha, schema.hora)
  const bounds = rangeBounds(filters.from, filters.to)
  const rows = await query(statsSql(moment, rangeSql(schema.fecha, schema.hora), shiftSql(moment)), [
    bounds.start,
    bounds.endExclusive,
    filters.turno,
  ])
  const data = parseJson(rows[0]?.data)
  return shapeStats(filters, data)
}

function statsSql(moment: string, range: string, shift: string): string {
  return `
    WITH filtrados AS MATERIALIZED (
      SELECT
        p.id_pedido,
        p.nombre_cliente,
        COALESCE(p.apellido_cliente, '') AS apellido_cliente,
        NULLIF(btrim(p.telefono_cliente::text), '') AS telefono_cliente,
        LOWER(COALESCE(p.tipo_pedido::text, '')) AS tipo,
        ${moment} AS momento,
        COALESCE(p.total, 0)::float8 AS venta
      FROM pedidos p
      WHERE (${range})
        AND LOWER(COALESCE(p.estado::text, '')) <> 'cancelado'
        AND ${shift}
    )
    SELECT json_build_object(
      'pedidos', (SELECT COUNT(*)::int FROM filtrados),
      'ventas', (SELECT COALESCE(SUM(venta), 0)::float8 FROM filtrados),
      'porDia', COALESCE((
        SELECT json_agg(json_build_object(
          'fecha', to_char(dia, 'YYYY-MM-DD'),
          'turno', turno,
          'pedidos', pedidos,
          'ventas', ventas
        ) ORDER BY dia, turno)
        FROM (
          SELECT
            momento::date AS dia,
            CASE WHEN EXTRACT(HOUR FROM momento) < 14 THEN 'manana' ELSE 'tarde' END AS turno,
            COUNT(*)::int AS pedidos,
            COALESCE(SUM(venta), 0)::float8 AS ventas
          FROM filtrados
          WHERE momento IS NOT NULL
          GROUP BY 1, 2
        ) dias
      ), '[]'::json),
      'porTipo', COALESCE((
        SELECT json_agg(json_build_object(
          'tipo', tipo,
          'pedidos', pedidos,
          'ventas', ventas
        ))
        FROM (
          SELECT
            CASE WHEN tipo = 'envio' THEN 'envio' WHEN tipo = 'retiro' THEN 'retiro' ELSE 'otro' END AS tipo,
            COUNT(*)::int AS pedidos,
            COALESCE(SUM(venta), 0)::float8 AS ventas
          FROM filtrados
          GROUP BY 1
        ) tipos
      ), '[]'::json),
      'porHora', COALESCE((
        SELECT json_agg(json_build_object(
          'hora', hora,
          'pedidos', pedidos,
          'ventas', ventas
        ) ORDER BY hora)
        FROM (
          SELECT
            EXTRACT(HOUR FROM momento)::int AS hora,
            COUNT(*)::int AS pedidos,
            COALESCE(SUM(venta), 0)::float8 AS ventas
          FROM filtrados
          WHERE momento IS NOT NULL
          GROUP BY 1
        ) horas
      ), '[]'::json),
      'clientes', COALESCE((
        SELECT json_agg(json_build_object(
          'nombre', nombre,
          'apellido', apellido,
          'telefono', telefono,
          'pedidos', pedidos,
          'ventas', ventas,
          'ultima', ultima
        ) ORDER BY pedidos DESC, ventas DESC)
        FROM (
          SELECT
            (ARRAY_AGG(nombre_cliente ORDER BY momento DESC))[1] AS nombre,
            (ARRAY_AGG(apellido_cliente ORDER BY momento DESC))[1] AS apellido,
            telefono_cliente AS telefono,
            COUNT(*)::int AS pedidos,
            COALESCE(SUM(venta), 0)::float8 AS ventas,
            to_char(MAX(momento), 'YYYY-MM-DD') AS ultima
          FROM filtrados
          WHERE telefono_cliente IS NOT NULL
          GROUP BY telefono_cliente
          ORDER BY COUNT(*) DESC, SUM(venta) DESC
          LIMIT 12
        ) frecuentes
      ), '[]'::json),
      'productos', COALESCE((
        SELECT json_agg(json_build_object(
          'id', id_producto,
          'nombre', nombre,
          'unidad', unidad,
          'cantidad', cantidad,
          'ventas', ventas
        ))
        FROM (
          SELECT
            id_producto,
            nombre,
            unidad,
            SUM(cantidad)::float8 AS cantidad,
            SUM(subtotal)::float8 AS ventas
          FROM (
            SELECT
              dp.id_producto,
              COALESCE(pr.nombre, 'Producto') AS nombre,
              COALESCE(
                NULLIF(btrim(dp.unidad_venta), ''),
                CASE WHEN pr.tipo_precio = 'peso' THEN 'kg' ELSE 'unidad' END
              ) AS unidad,
              COALESCE(dp.cantidad, 0)::float8 AS cantidad,
              COALESCE(dp.subtotal, COALESCE(dp.precio, 0) * COALESCE(dp.cantidad, 0), 0)::float8 AS subtotal
            FROM detalle_pedido dp
            JOIN filtrados f ON f.id_pedido = dp.id_pedido
            LEFT JOIN productos pr ON pr.id_producto = dp.id_producto
            WHERE dp.id_producto IS DISTINCT FROM 999
              AND COALESCE(pr.nombre, '') <> 'Costo de Envío'
          ) lineas
          GROUP BY id_producto, nombre, unidad
        ) productos
      ), '[]'::json)
    ) AS data
  `
}

function parseJson(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
  }
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asList(value: unknown): Record<string, unknown>[] {
  if (typeof value === "string") {
    try {
      return asList(JSON.parse(value))
    } catch {
      return []
    }
  }
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : []
}

function shapeStats(filters: StatsQuery, data: Record<string, unknown>): StatsReport {
  const pedidos = whole(data.pedidos)
  const ventas = money(data.ventas)
  const rawDays: RawDay[] = asList(data.porDia).map((row) => ({
    fecha: text(row.fecha),
    turno: row.turno === "tarde" ? "tarde" : "manana",
    pedidos: whole(row.pedidos),
    ventas: money(row.ventas),
  }))
  const porDia = fillDays(filters.from, filters.to, rawDays)
  const porTurno = (["manana", "tarde"] as const).map((turno) => ({
    turno,
    pedidos: rawDays.filter((row) => row.turno === turno).reduce((sum, row) => sum + row.pedidos, 0),
    ventas: money(rawDays.filter((row) => row.turno === turno).reduce((sum, row) => sum + row.ventas, 0)),
  }))
  const tipos = new Map(
    asList(data.porTipo).map((row) => [
      text(row.tipo),
      { pedidos: whole(row.pedidos), ventas: money(row.ventas) },
    ]),
  )
  const porTipo: TipoPoint[] = (["retiro", "envio"] as const).map((tipo) => ({
    tipo,
    pedidos: tipos.get(tipo)?.pedidos ?? 0,
    ventas: tipos.get(tipo)?.ventas ?? 0,
  }))
  const otro = tipos.get("otro")
  if (otro && (otro.pedidos > 0 || otro.ventas > 0)) porTipo.push({ tipo: "otro", ...otro })

  const hours = new Map(
    asList(data.porHora).map((row) => [
      whole(row.hora),
      { hora: whole(row.hora), pedidos: whole(row.pedidos), ventas: money(row.ventas) },
    ]),
  )
  const hourKeys = new Set<number>()
  for (let hora = 8; hora <= 21; hora++) hourKeys.add(hora)
  for (const hora of hours.keys()) hourKeys.add(hora)
  const porHora = [...hourKeys]
    .filter((hora) => hora >= 0 && hora <= 23)
    .sort((a, b) => a - b)
    .map((hora) => hours.get(hora) ?? { hora, pedidos: 0, ventas: 0 })

  const products: ProductPoint[] = asList(data.productos).map((row) => ({
    id: whole(row.id),
    nombre: text(row.nombre) || "Producto",
    unidad: text(row.unidad) || "unidad",
    cantidad: Math.round(num(row.cantidad) * 1000) / 1000,
    ventas: money(row.ventas),
  }))
  const topCantidad = [...products].sort((a, b) => b.cantidad - a.cantidad || b.ventas - a.ventas).slice(0, 8)
  const topVentas = [...products].sort((a, b) => b.ventas - a.ventas || b.cantidad - a.cantidad).slice(0, 8)

  const clientes: CustomerPoint[] = asList(data.clientes).map((row) => ({
    nombre: customerLabel(text(row.apellido), text(row.nombre)),
    telefono: maskPhone(text(row.telefono)),
    pedidos: whole(row.pedidos),
    ventas: money(row.ventas),
    ultima: text(row.ultima),
  }))

  return {
    desde: filters.from,
    hasta: filters.to,
    turno: filters.turno ?? "todos",
    zona: "America/Argentina/Cordoba",
    resumen: {
      pedidos,
      ventas,
      ticketPromedio: pedidos > 0 ? money(ventas / pedidos) : 0,
    },
    porDia,
    porTurno,
    porTipo,
    porHora,
    topCantidad,
    topVentas,
    clientes,
  }
}

function fillDays(from: string, to: string, rows: RawDay[]): DayPoint[] {
  const byDate = new Map<string, DayPoint>()
  for (const fecha of eachDate(from, to)) {
    byDate.set(fecha, { fecha, manana: 0, tarde: 0, pedidosManana: 0, pedidosTarde: 0 })
  }
  for (const row of rows) {
    const point = byDate.get(row.fecha) ?? {
      fecha: row.fecha,
      manana: 0,
      tarde: 0,
      pedidosManana: 0,
      pedidosTarde: 0,
    }
    if (row.turno === "manana") {
      point.manana = row.ventas
      point.pedidosManana = row.pedidos
    } else {
      point.tarde = row.ventas
      point.pedidosTarde = row.pedidos
    }
    byDate.set(row.fecha, point)
  }
  return [...byDate.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export type HistoryQuery = StatsQuery & {
  estado: string | null
  text: string | null
  orderNumber: string | null
  limit: number
  offset: number
}

export type HistoryRow = {
  id: number
  numero: string
  cliente: string
  telefono: string
  tipo: string
  estado: string
  total: number
  fecha: string
  hora: string
  turno: Turno
}

export async function getHistory(filters: HistoryQuery): Promise<{ total: number; pedidos: HistoryRow[] }> {
  const schema = await clockSchema()
  const moment = momentSql(schema.fecha, schema.hora)
  const bounds = rangeBounds(filters.from, filters.to)
  const shared = [bounds.start, bounds.endExclusive, filters.turno, filters.estado, filters.text ? escapeLike(filters.text) : null, filters.orderNumber]
  const sqlArgs = [moment, rangeSql(schema.fecha, schema.hora), shiftSql(moment)] as const
  const [countRows, rows] = await Promise.all([
    query(historyCountSql(...sqlArgs), shared),
    query(historySql(...sqlArgs), [...shared, filters.limit, filters.offset]),
  ])
  return {
    total: whole(countRows[0]?.total),
    pedidos: rows.map((row) => ({
      id: whole(row.id_pedido),
      numero: String(whole(row.id_pedido)).padStart(4, "0"),
      cliente: customerLabel(text(row.apellido_cliente), text(row.nombre_cliente)),
      telefono: text(row.telefono_cliente),
      tipo: text(row.tipo),
      estado: text(row.estado),
      total: money(row.venta),
      fecha: text(row.fecha),
      hora: text(row.hora),
      turno: row.turno === "tarde" ? "tarde" : "manana",
    })),
  }
}

function historySql(moment: string, range: string, shift: string): string {
  return `
    WITH filtrados AS MATERIALIZED (
      SELECT
        p.id_pedido,
        p.nombre_cliente,
        COALESCE(p.apellido_cliente, '') AS apellido_cliente,
        COALESCE(p.telefono_cliente::text, '') AS telefono_cliente,
        COALESCE(p.tipo_pedido::text, '') AS tipo,
        COALESCE(p.estado::text, '') AS estado,
        COALESCE(p.total, 0)::float8 AS venta,
        ${moment} AS momento
      FROM pedidos p
      WHERE (${range})
        AND ${shift}
        AND ($4::text IS NULL OR LOWER(COALESCE(p.estado::text, '')) = LOWER($4::text))
        AND (
          $5::text IS NULL
          OR COALESCE(p.nombre_cliente, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR COALESCE(p.apellido_cliente, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR (COALESCE(p.nombre_cliente, '') || ' ' || COALESCE(p.apellido_cliente, '')) ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR COALESCE(p.telefono_cliente::text, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
        )
        AND ($6::text IS NULL OR p.id_pedido::text = $6)
    )
    SELECT
      id_pedido,
      nombre_cliente,
      apellido_cliente,
      telefono_cliente,
      tipo,
      estado,
      venta,
      to_char(momento, 'YYYY-MM-DD') AS fecha,
      to_char(momento, 'HH24:MI') AS hora,
      CASE WHEN EXTRACT(HOUR FROM momento) < 14 THEN 'manana' ELSE 'tarde' END AS turno
    FROM filtrados
    ORDER BY momento DESC NULLS LAST, id_pedido DESC
    LIMIT $7 OFFSET $8
  `
}

function historyCountSql(_moment: string, range: string, shift: string): string {
  return `
    WITH filtrados AS (
      SELECT p.id_pedido
      FROM pedidos p
      WHERE (${range})
        AND ${shift}
        AND ($4::text IS NULL OR LOWER(COALESCE(p.estado::text, '')) = LOWER($4::text))
        AND (
          $5::text IS NULL
          OR COALESCE(p.nombre_cliente, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR COALESCE(p.apellido_cliente, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR (COALESCE(p.nombre_cliente, '') || ' ' || COALESCE(p.apellido_cliente, '')) ILIKE '%' || $5 || '%' ESCAPE '\\'
          OR COALESCE(p.telefono_cliente::text, '') ILIKE '%' || $5 || '%' ESCAPE '\\'
        )
        AND ($6::text IS NULL OR p.id_pedido::text = $6)
    )
    SELECT COUNT(*)::int AS total FROM filtrados
  `
}

export type OrderDetail = HistoryRow & {
  observaciones: string
  metodoPago: string
  costoEnvio: number
  tomadoPorTelefono: boolean
  direccion: string
  empleado: string
  vendedor: string
  items: Array<{
    nombre: string
    cantidad: number
    unidad: string
    subtotal: number
    observaciones: string
  }>
}

export async function getOrderDetail(id: number): Promise<OrderDetail | null> {
  const schema = await clockSchema()
  const moment = momentSql(schema.fecha, schema.hora)
  const [orders, items] = await Promise.all([
    query(detailSql(moment), [id]),
    query(
      `
        SELECT
          COALESCE(pr.nombre, 'Producto') AS nombre,
          COALESCE(dp.cantidad, 0)::float8 AS cantidad,
          COALESCE(
            NULLIF(btrim(dp.unidad_venta), ''),
            CASE WHEN pr.tipo_precio = 'peso' THEN 'kg' ELSE 'unidad' END
          ) AS unidad,
          COALESCE(dp.subtotal, COALESCE(dp.precio, 0) * COALESCE(dp.cantidad, 0), 0)::float8 AS subtotal,
          COALESCE(dp.observaciones, '') AS observaciones
        FROM detalle_pedido dp
        LEFT JOIN productos pr ON pr.id_producto = dp.id_producto
        WHERE dp.id_pedido = $1
        ORDER BY dp.id_detalle
      `,
      [id],
    ),
  ])
  const row = orders[0]
  if (!row) return null
  const calle = text(row.calle)
  const numero = text(row.numero_calle)
  const piso = text(row.piso)
  const departamento = text(row.departamento)
  const linea = [calle, numero].filter(Boolean).join(" ")
  const extra = [piso ? `piso ${piso}` : "", departamento ? `dpto ${departamento}` : ""].filter(Boolean).join(" ")
  const direccion = [linea, extra].filter(Boolean).join(", ") || text(row.direccion)
  return {
    id: whole(row.id_pedido),
    numero: String(whole(row.id_pedido)).padStart(4, "0"),
    cliente: customerLabel(text(row.apellido_cliente), text(row.nombre_cliente)),
    telefono: text(row.telefono_cliente),
    tipo: text(row.tipo),
    estado: text(row.estado),
    total: money(row.venta),
    fecha: text(row.fecha),
    hora: text(row.hora),
    turno: row.turno === "tarde" ? "tarde" : "manana",
    observaciones: text(row.observaciones),
    metodoPago: text(row.metodo_pago),
    costoEnvio: money(row.costo_envio),
    tomadoPorTelefono: row.tomado_por_telefono === true || row.tomado_por_telefono === "true",
    direccion,
    empleado: text(row.empleado_nombre),
    vendedor: text(row.vendedor_numero),
    items: items.map((item) => ({
      nombre: text(item.nombre) || "Producto",
      cantidad: Math.round(num(item.cantidad) * 1000) / 1000,
      unidad: text(item.unidad) || "unidad",
      subtotal: money(item.subtotal),
      observaciones: text(item.observaciones),
    })),
  }
}

function detailSql(moment: string): string {
  return `
    SELECT
      p.id_pedido,
      p.nombre_cliente,
      COALESCE(p.apellido_cliente, '') AS apellido_cliente,
      COALESCE(p.telefono_cliente::text, '') AS telefono_cliente,
      COALESCE(p.tipo_pedido::text, '') AS tipo,
      COALESCE(p.estado::text, '') AS estado,
      COALESCE(p.total, 0)::float8 AS venta,
      COALESCE(p.costo_envio, 0)::float8 AS costo_envio,
      COALESCE(p.observaciones, '') AS observaciones,
      COALESCE(p.metodo_pago::text, '') AS metodo_pago,
      p.tomado_por_telefono,
      COALESCE(p.vendedor_numero::text, '') AS vendedor_numero,
      to_char(${moment}, 'YYYY-MM-DD') AS fecha,
      to_char(${moment}, 'HH24:MI') AS hora,
      CASE WHEN EXTRACT(HOUR FROM ${moment}) < 14 THEN 'manana' ELSE 'tarde' END AS turno,
      e.nombre AS empleado_nombre,
      c.calle,
      c.numero_calle,
      c.piso,
      c.departamento,
      c.direccion
    FROM pedidos p
    LEFT JOIN empleados e ON p.id_empleado = e.id_empleado
    LEFT JOIN clientes c ON p.telefono_cliente = c.telefono
    WHERE p.id_pedido = $1
    LIMIT 1
  `
}
