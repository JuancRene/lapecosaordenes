// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import {
  addDays,
  cordobaToday,
  shopCalendarDay,
  csvCell,
  daysInclusive,
  escapeLike,
  historialToCsv,
  maskPhone,
  parseRange,
  parseSearch,
  parseTurno,
  toCsv,
  ventasToCsv,
} from "./stats-format.ts"
import { clockKind, momentSql, rangeSql, shiftSql } from "./stats-sql.ts"

const noonUtc = new Date("2026-12-14T15:00:00Z")

test("el día de Córdoba es UTC-3", () => {
  assert.equal(cordobaToday(new Date("2026-12-14T02:30:00Z")), "2026-12-13")
  assert.equal(cordobaToday(new Date("2026-12-14T03:00:00Z")), "2026-12-14")
})

test("un horario de la noche en Córdoba no pasa al día siguiente", () => {
  assert.equal(shopCalendarDay("2026-12-23T21:30:00"), "2026-12-23")
  assert.equal(shopCalendarDay("2026-12-23"), "2026-12-23")
  assert.equal(shopCalendarDay("2026-12-24T00:30:00.000Z"), "2026-12-23")
  assert.equal(shopCalendarDay(new Date("2026-12-24T00:30:00.000Z")), "2026-12-23")
})

test("el rango por defecto son 14 días y rechaza más de un año", () => {
  const range = parseRange(null, null, noonUtc)
  assert.equal(range.to, "2026-12-14")
  assert.equal(range.from, "2026-12-01")
  assert.equal(daysInclusive(range.from, range.to), 14)
  assert.equal(parseRange("2026-12-20", "2026-12-01").error?.length > 0, true)
  assert.equal(parseRange("2024-01-01", "2026-01-01").error, "El rango máximo es de un año.")
})

test("suma días de calendario sin depender del huso de la máquina", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01")
})

test("el turno mañana acepta la palabra con tilde", () => {
  assert.equal(parseTurno("mañana").turno, "manana")
  assert.equal(parseTurno("tarde").turno, "tarde")
  assert.equal(parseTurno("todos").turno, null)
  assert.equal(parseTurno("noche").error?.includes("turno"), true)
})

test("un número de pedido no se busca como nombre", () => {
  assert.deepEqual(parseSearch("0012"), { text: null, orderNumber: "12" })
  assert.deepEqual(parseSearch("#7"), { text: null, orderNumber: "7" })
  assert.equal(parseSearch("Ana").text, "Ana")
  assert.equal(parseSearch("%").text, "%")
})

test("el teléfono frecuente queda enmascarado y el CSV no ejecuta fórmulas", () => {
  assert.equal(maskPhone("3515551234"), "***1234")
  assert.equal(maskPhone("12"), "****")
  assert.equal(csvCell("=1+1"), "'=1+1")
  assert.equal(escapeLike("100%_a"), "100\\%\\_a")
  const csv = toCsv(["Nombre"], [["=cmd"]])
  assert.equal(csv.startsWith("\uFEFF"), true)
  assert.match(csv, /'=cmd/)
})

test("los CSV usan punto y coma y coma decimal", () => {
  const ventas = ventasToCsv({
    porDia: [{ fecha: "2026-12-24", manana: 1500.5, tarde: 0, pedidosManana: 2, pedidosTarde: 0 }],
    resumen: { pedidos: 2, ventas: 1500.5, ticketPromedio: 750.25 },
  })
  assert.match(ventas, /24\/12\/2026;Mañana;2;1500,50;750,25/)
  const historial = historialToCsv([
    {
      numero: "0012",
      fecha: "2026-12-24",
      hora: "11:00",
      turno: "manana",
      cliente: "Pérez, Ana",
      telefono: "351000",
      tipo: "envio",
      estado: "pendiente",
      total: 10,
    },
  ])
  assert.match(historial, /0012;24\/12\/2026;11:00;Mañana;Pérez, Ana/)
})

test("timestamp sin zona se lee como reloj local y timestamptz se pasa a Córdoba", () => {
  assert.equal(clockKind("timestamp without time zone"), "timestamp")
  assert.equal(clockKind("timestamp with time zone"), "timestamptz")
  const local = momentSql("timestamp", "timestamp")
  assert.equal(local.includes("AT TIME ZONE"), false)
  assert.match(local, /fecha_retiro/)
  const zoned = rangeSql("timestamptz", "timestamptz")
  assert.match(zoned, /AT TIME ZONE 'America\/Argentina\/Cordoba'/)
  assert.match(zoned, /\$1::timestamp/)
  const shift = shiftSql(momentSql("timestamp", "timestamp"))
  assert.match(shift, /EXTRACT\(HOUR FROM/)
  assert.match(shift, /< 14/)
  assert.throws(() => clockKind("integer"))
})
