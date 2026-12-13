import { addDays, cordobaToday, daysInclusive, isIsoDate, rangeBounds } from "./stats-format"
import { columnBoundsSql, type ClockKind } from "./stats-sql"

/** Retiros y envíos que se muestran si nadie eligió un día. */
export const RETIRO_PAST_DAYS = 7
export const RETIRO_FUTURE_DAYS = 45
/** Pedidos creados hace poco, para la pantalla de administración. */
export const CREACION_PAST_DAYS = 14
export const MAX_LIST_DAYS = 120

export type OrderListField = "retiro" | "creacion"

export type OrderListQuery = {
  field: OrderListField
  from: string
  to: string
  recent: boolean
}

export type OrderClock = {
  fecha: ClockKind
  envio: ClockKind | null
  hora: ClockKind
}

export function recentRetiroRange(now = new Date()): { from: string; to: string } {
  const today = cordobaToday(now)
  return { from: addDays(today, -RETIRO_PAST_DAYS), to: addDays(today, RETIRO_FUTURE_DAYS) }
}

export function recentCreacionRange(now = new Date()): { from: string; to: string } {
  const today = cordobaToday(now)
  return { from: addDays(today, -CREACION_PAST_DAYS), to: today }
}

function emptyQuery(now: Date): OrderListQuery {
  const range = recentRetiroRange(now)
  return { field: "retiro", from: range.from, to: range.to, recent: true }
}

/**
 * Arma el filtro del listado. Sin fechas, usa la ventana reciente.
 * Con una fecha (from = to) trae solo ese día. `recent=1` suma los
 * pedidos en curso para que no desaparezcan del tablero.
 */
export function readOrderListQuery(
  params: { get(name: string): string | null },
  now = new Date(),
): { query: OrderListQuery; error?: string } {
  const fieldRaw = params.get("field")
  if (fieldRaw && fieldRaw !== "retiro" && fieldRaw !== "creacion") {
    return { query: emptyQuery(now), error: "El filtro de pedidos no es válido." }
  }
  const field: OrderListField = fieldRaw === "creacion" ? "creacion" : "retiro"
  const recent = params.get("recent") === "1"
  const from = params.get("from")
  const to = params.get("to")

  if (!from && !to) {
    const range = field === "creacion" ? recentCreacionRange(now) : recentRetiroRange(now)
    return { query: { field, from: range.from, to: range.to, recent: true } }
  }

  if (!from || !to || !isIsoDate(from) || !isIsoDate(to)) {
    return { query: emptyQuery(now), error: "La fecha del listado no es válida." }
  }
  if (from > to) {
    return {
      query: { field, from, to, recent },
      error: "La fecha desde tiene que ser anterior o igual a la fecha hasta.",
    }
  }
  if (daysInclusive(from, to) > MAX_LIST_DAYS) {
    return { query: { field, from, to, recent }, error: "El rango del listado es demasiado largo." }
  }
  return { query: { field, from, to, recent } }
}

export function ordersListSearch(field: OrderListField, date: string, now = new Date()): string {
  const params = new URLSearchParams()
  params.set("field", field)
  if (date && isIsoDate(date)) {
    // Un día de más a cada lado: el filtro de la pantalla usa la hora local
    // del navegador y puede correr unas horas respecto del valor guardado.
    params.set("from", addDays(date, -1))
    params.set("to", addDays(date, 1))
  } else {
    const range = field === "creacion" ? recentCreacionRange(now) : recentRetiroRange(now)
    params.set("from", range.from)
    params.set("to", range.to)
    params.set("recent", "1")
  }
  return params.toString()
}

function missing(column: "p.fecha_retiro" | "p.fecha_envio", kind: ClockKind): string {
  if (kind === "text") return `NULLIF(btrim(${column}), '') IS NULL`
  return `${column} IS NULL`
}

const ORDER_LIST_SQL = /^[\sA-Za-z0-9_$.()',:<>=\-\/]+$/

export function assertOrderListSql(whereSql: string) {
  if (!ORDER_LIST_SQL.test(whereSql)) throw new Error("Filtro SQL inesperado")
}

/** WHERE parametrizado. Las fechas van en $1... y el SQL solo sale de este archivo. */
export function orderListFilter(
  query: OrderListQuery,
  clock: OrderClock,
  now = new Date(),
): { where: string; params: string[] } {
  const primary = rangeBounds(query.from, query.to)

  if (!query.recent) {
    const column = query.field === "creacion" ? "p.hora_creacion" : "p.fecha_retiro"
    const kind = query.field === "creacion" ? clock.hora : clock.fecha
    return {
      where: columnBoundsSql(column, kind, "$1", "$2"),
      params: [primary.start, primary.endExclusive],
    }
  }

  if (query.field === "creacion") {
    const pickup = rangeBounds(recentRetiroRange(now).from, recentRetiroRange(now).to)
    const parts = [
      columnBoundsSql("p.hora_creacion", clock.hora, "$1", "$2"),
      columnBoundsSql("p.fecha_retiro", clock.fecha, "$3", "$4"),
    ]
    if (clock.envio) parts.push(columnBoundsSql("p.fecha_envio", clock.envio, "$3", "$4"))
    return {
      where: `(${parts.join(" OR ")})`,
      params: [primary.start, primary.endExclusive, pickup.start, pickup.endExclusive],
    }
  }

  const today = cordobaToday(now)
  const undated = rangeBounds(addDays(today, -RETIRO_PAST_DAYS), today)
  const parts = [columnBoundsSql("p.fecha_retiro", clock.fecha, "$1", "$2")]
  if (clock.envio) parts.push(columnBoundsSql("p.fecha_envio", clock.envio, "$1", "$2"))
  const blanks = [missing("p.fecha_retiro", clock.fecha)]
  if (clock.envio) blanks.push(missing("p.fecha_envio", clock.envio))
  parts.push(`(${blanks.join(" AND ")} AND ${columnBoundsSql("p.hora_creacion", clock.hora, "$3", "$4")})`)
  return {
    where: `(${parts.join(" OR ")})`,
    params: [primary.start, primary.endExclusive, undated.start, undated.endExclusive],
  }
}
