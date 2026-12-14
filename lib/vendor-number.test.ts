// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { vendorNumberForEmployee } from "./vendor-number.ts"

test("el vendedor del mostrador es el id del usuario si entra en dos dígitos", () => {
  assert.equal(vendorNumberForEmployee({ id_empleado: 2 }), "2")
  assert.equal(vendorNumberForEmployee({ id: 12 }), "12")
  assert.equal(vendorNumberForEmployee({ id_empleado: 100 }), "")
  assert.equal(vendorNumberForEmployee(null), "")
})
