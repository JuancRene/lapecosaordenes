// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { assertDemoNotProduction, demoAllowed } from "./guard.ts"

test("el demo no se puede prender en producción aunque la variable esté en 1", () => {
  assert.equal(demoAllowed("production", "1"), false)
  assert.equal(demoAllowed("production", undefined), false)
  assert.throws(() => assertDemoNotProduction("production"))
})

test("el demo solo entra en desarrollo con el flag explícito", () => {
  assert.equal(demoAllowed("development", "1"), true)
  assert.equal(demoAllowed("development", "0"), false)
  assert.equal(demoAllowed("test", "1"), true)
  assert.doesNotThrow(() => assertDemoNotProduction("development"))
})
