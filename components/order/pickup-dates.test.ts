// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import {
  calculateDefaultPickupTime,
  formatLocalDate,
  getAllowedDecemberDate,
  getPickupShift,
  validatePickupTime,
} from "./pickup-dates.ts"

test("la fecha local no pasa por UTC", () => {
  const formatted = formatLocalDate(new Date(2026, 11, 24, 8, 30))
  assert.equal(formatted, "2026-12-24T08:30")
})

test("el turno corta a las 14", () => {
  assert.equal(getPickupShift("2026-12-24T08:30"), "mañana")
  assert.equal(getPickupShift("2026-12-24T13:30"), "mañana")
  assert.equal(getPickupShift("2026-12-24T17:30"), "tarde")
  assert.equal(getPickupShift(""), null)
  assert.equal(getPickupShift(undefined), null)
})

test("solo diciembre 23, 24, 30 y 31, dentro de los dos turnos", () => {
  assert.equal(validatePickupTime("").valid, false)
  assert.equal(validatePickupTime("2026-12-22T10:00").valid, false)
  assert.equal(validatePickupTime("2026-11-24T10:00").valid, false)
  assert.equal(validatePickupTime("2026-12-24T14:00").valid, false)
  assert.equal(validatePickupTime("2026-12-24T08:29").valid, false)
  assert.equal(validatePickupTime("2026-12-24T21:01").valid, false)
  assert.equal(validatePickupTime("2026-12-24T08:30").valid, true)
  assert.equal(validatePickupTime("2026-12-24T13:30").valid, true)
  assert.equal(validatePickupTime("2026-12-31T17:30").valid, true)
  assert.equal(validatePickupTime("2026-12-30T21:00").valid, true)
  assert.match(validatePickupTime("2026-12-25T10:00").message, /23, 24, 30 y 31/)
})

test("un día que no es de retiro salta al próximo permitido", () => {
  const fromMarch = getAllowedDecemberDate(new Date(2026, 2, 1), 1)
  assert.equal(fromMarch.getMonth(), 11)
  assert.equal(fromMarch.getDate(), 23)

  const fromDec13 = getAllowedDecemberDate(new Date(2026, 11, 13), 1)
  assert.equal(fromDec13.getDate(), 23)

  const before = getAllowedDecemberDate(new Date(2026, 11, 22), -1)
  assert.equal(before.getFullYear(), 2025)
  assert.equal(before.getMonth(), 11)
  assert.equal(before.getDate(), 31)
})

test("el horario sugerido cae en un día permitido", () => {
  const morning = calculateDefaultPickupTime(new Date(2026, 11, 13, 10, 15))
  assert.equal(morning, "2026-12-23T13:00")
  assert.equal(validatePickupTime(morning).valid, true)

  const afterClose = calculateDefaultPickupTime(new Date(2026, 11, 24, 20, 0))
  assert.equal(afterClose, "2026-12-30T08:30")
  assert.equal(getPickupShift(afterClose), "mañana")
})
