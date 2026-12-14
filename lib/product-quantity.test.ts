// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { formatQuantity, roundQuantity } from "./product-quantity.ts"

test("un cuarto y tres cuartos de kilo no se redondean a un decimal", () => {
  assert.equal(roundQuantity(0.25, true), 0.25)
  assert.equal(roundQuantity(0.75, true), 0.75)
  assert.equal(roundQuantity(1.5, true), 1.5)
  assert.equal(roundQuantity(1 + 0.25, true), 1.25)
  assert.equal(roundQuantity(0.05, true), 0.1)
  assert.equal(roundQuantity(80, true), 50)
})

test("por unidad sigue siendo un entero entre 1 y 99", () => {
  assert.equal(roundQuantity(2.8, false), 2)
  assert.equal(roundQuantity(0.2, false), 1)
  assert.equal(formatQuantity(1), "1")
  assert.equal(formatQuantity(0.25), "0.25")
})
