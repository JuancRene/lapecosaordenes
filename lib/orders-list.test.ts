// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import {
  CREACION_PAST_DAYS,
  MAX_LIST_DAYS,
  RETIRO_FUTURE_DAYS,
  RETIRO_PAST_DAYS,
  assertOrderListSql,
  orderListFilter,
  ordersListSearch,
  readOrderListQuery,
  recentCreacionRange,
  recentRetiroRange,
} from "./orders-list.ts"
import { addDays, daysInclusive } from "./stats-format.ts"

const noonUtc = new Date("2026-12-14T15:00:00Z")
const localClock = { fecha: "timestamp", envio: "timestamp", hora: "timestamp" }
const zonedClock = { fecha: "timestamptz", envio: "timestamptz", hora: "timestamptz" }

function maxParam(sql) {
  const nums = [...sql.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]))
  return Math.max(...nums)
}

test("la ventana reciente cubre la semana pasada y el mes y medio que viene", () => {
  const retiro = recentRetiroRange(noonUtc)
  assert.equal(retiro.from, addDays("2026-12-14", -RETIRO_PAST_DAYS))
  assert.equal(retiro.to, addDays("2026-12-14", RETIRO_FUTURE_DAYS))
  assert.equal(daysInclusive(retiro.from, retiro.to) <= MAX_LIST_DAYS, true)
  const creacion = recentCreacionRange(noonUtc)
  assert.equal(creacion.from, addDays("2026-12-14", -CREACION_PAST_DAYS))
  assert.equal(creacion.to, "2026-12-14")
})

test("sin fechas el listado no pide el historial completo", () => {
  const parsed = readOrderListQuery({ get: () => null }, noonUtc)
  assert.equal(parsed.error, undefined)
  assert.equal(parsed.query.recent, true)
  assert.equal(parsed.query.field, "retiro")
  assert.equal(parsed.query.from, recentRetiroRange(noonUtc).from)
})

test("un día elegido queda acotado y un rango enorme se rechaza", () => {
  const day = readOrderListQuery(
    {
      get(name) {
        if (name === "field") return "creacion"
        if (name === "from" || name === "to") return "2025-12-24"
        return null
      },
    },
    noonUtc,
  )
  assert.equal(day.error, undefined)
  assert.equal(day.query.recent, false)
  assert.equal(day.query.from, "2025-12-24")
  assert.equal(day.query.to, "2025-12-24")

  const huge = readOrderListQuery({
    get(name) {
      if (name === "from") return "2020-01-01"
      if (name === "to") return "2026-12-01"
      return null
    },
  })
  assert.match(huge.error, /demasiado largo/)
  assert.match(readOrderListQuery({ get: (name) => (name === "field" ? "turno" : null) }).error, /no es válido/)
})

test("el día puntual filtra una sola columna y la ventana reciente no", () => {
  const day = orderListFilter(
    { field: "retiro", from: "2026-12-24", to: "2026-12-24", recent: false },
    localClock,
    noonUtc,
  )
  assert.equal(day.where.includes("fecha_envio"), false)
  assert.equal(day.where.includes(" OR "), false)
  assert.equal(day.where.includes("AT TIME ZONE"), false)
  assert.deepEqual(day.params, ["2026-12-24 00:00:00", "2026-12-25 00:00:00"])
  assert.equal(maxParam(day.where), day.params.length)
  assert.doesNotThrow(() => assertOrderListSql(day.where))

  const recent = orderListFilter(
    { field: "retiro", from: "2026-12-07", to: "2027-01-28", recent: true },
    zonedClock,
    noonUtc,
  )
  assert.match(recent.where, /fecha_envio/)
  assert.match(recent.where, /hora_creacion/)
  assert.match(recent.where, /AT TIME ZONE 'America\/Argentina\/Cordoba'/)
  assert.equal(maxParam(recent.where), recent.params.length)
  assert.equal(recent.params[2], "2026-12-07 00:00:00")
  assert.equal(recent.params[3], "2026-12-15 00:00:00")
  assert.doesNotThrow(() => assertOrderListSql(recent.where))
  assert.throws(() => assertOrderListSql("1; DROP TABLE pedidos"))
})

test("administración reciente incluye creados y retiros, y la URL del día no manda recent", () => {
  const admin = orderListFilter(
    { field: "creacion", from: "2026-11-30", to: "2026-12-14", recent: true },
    { fecha: "timestamp", envio: null, hora: "timestamp" },
    noonUtc,
  )
  assert.match(admin.where, /hora_creacion/)
  assert.match(admin.where, /fecha_retiro/)
  assert.equal(admin.where.includes("fecha_envio"), false)
  assert.equal(maxParam(admin.where), admin.params.length)
  assert.doesNotThrow(() => assertOrderListSql(admin.where))

  const daySearch = ordersListSearch("retiro", "2026-12-24", noonUtc)
  assert.equal(daySearch.includes("recent"), false)
  assert.match(daySearch, /from=2026-12-23/)
  assert.match(daySearch, /to=2026-12-25/)
  assert.match(ordersListSearch("retiro", "", noonUtc), /recent=1/)
  assert.match(ordersListSearch("creacion", "", noonUtc), /field=creacion/)
})
