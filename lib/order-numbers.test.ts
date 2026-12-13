import assert from "node:assert/strict"
import test from "node:test"
import { allocateUniqueId, getShiftIdRange, pickNextOrderId, shiftFromHour } from "./order-numbers.ts"
import { parsePositiveInt, parsePositivePrice } from "./numbers.ts"

test("los rangos de diciembre coinciden con cada turno", () => {
  assert.deepEqual(getShiftIdRange(23, "mañana"), { min: 1, max: 50 })
  assert.deepEqual(getShiftIdRange(23, "tarde"), { min: 51, max: 100 })
  assert.deepEqual(getShiftIdRange(24, "mañana"), { min: 101, max: 250 })
  assert.deepEqual(getShiftIdRange(24, "tarde"), { min: 251, max: 400 })
  assert.deepEqual(getShiftIdRange(30, "mañana"), { min: 401, max: 450 })
  assert.deepEqual(getShiftIdRange(30, "tarde"), { min: 451, max: 500 })
  assert.deepEqual(getShiftIdRange(31, "mañana"), { min: 501, max: 650 })
  assert.deepEqual(getShiftIdRange(31, "tarde"), { min: 651, max: 800 })
  assert.equal(getShiftIdRange(25, "mañana"), null)
})

test("el turno corta a las 14", () => {
  assert.equal(shiftFromHour(8), "mañana")
  assert.equal(shiftFromHour(13), "mañana")
  assert.equal(shiftFromHour(14), "tarde")
  assert.equal(shiftFromHour(17), "tarde")
})

test("un rango lleno no devuelve el primer número", () => {
  const taken = Array.from({ length: 50 }, (_, index) => index + 1)
  assert.equal(pickNextOrderId(taken, 1, 50), null)
})

test("usa el primer hueco y saltea números ya ocupados", () => {
  assert.equal(pickNextOrderId([1, 2, 4], 1, 50), 3)
  assert.equal(pickNextOrderId([], 51, 100), 51)
})

test("pedidos concurrentes no se pisan y no pasan del rango", async () => {
  const used = new Set<number>()
  const inserted: number[] = []

  const create = () =>
    allocateUniqueId({
      min: 1,
      max: 5,
      readTaken: async () => [...used],
      tryInsert: async (id) => {
        await new Promise((resolve) => setTimeout(resolve, 2))
        if (used.has(id)) {
          const error = new Error("duplicate key value violates unique constraint") as Error & { code: string }
          error.code = "23505"
          throw error
        }
        used.add(id)
        inserted.push(id)
      },
    })

  const results = await Promise.all(Array.from({ length: 8 }, () => create()))
  const ok = results.filter((result) => result.ok)
  const full = results.filter((result) => !result.ok && result.reason === "range_full")

  assert.equal(ok.length, 5)
  assert.equal(full.length, 3)
  assert.equal(used.size, 5)
  assert.deepEqual([...used].sort((a, b) => a - b), [1, 2, 3, 4, 5])
  assert.equal(new Set(inserted).size, inserted.length)
})

test("parseInt estricto no convierte texto en NaN ni en un entero parcial", () => {
  assert.equal(parsePositiveInt("12"), 12)
  assert.equal(parsePositiveInt(4), 4)
  assert.equal(parsePositiveInt(""), null)
  assert.equal(parsePositiveInt("12abc"), null)
  assert.equal(parsePositiveInt("12.5"), null)
  assert.equal(parsePositiveInt("NaN"), null)
  assert.equal(parsePositiveInt(Number.NaN), null)
  assert.equal(parsePositiveInt(0), null)
  assert.equal(parsePositivePrice("1500,50"), 1500.5)
  assert.equal(parsePositivePrice("abc"), null)
  assert.equal(parsePositivePrice("NaN"), null)
  assert.equal(parsePositivePrice(0), null)
})
