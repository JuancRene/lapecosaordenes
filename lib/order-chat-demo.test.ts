// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { demoChatReply } from "./order-chat-demo.ts"

test("dos napolitanas de pollo no dice que no están y van por unidad", () => {
  const reply = demoChatReply("Juan Pérez 3511234567, dos napolitanas de pollo, retira el 31 a la tarde")
  assert.doesNotMatch(reply.texto, /no encontr/i)
  assert.equal(reply.borrador?.items[0]?.nombre, "Napolitana de Pollo")
  assert.equal(reply.borrador?.items[0]?.cantidad, 2)
  assert.equal(reply.borrador?.items[0]?.unidad, "unidad")
  assert.match(reply.borrador?.items[0]?.nota || "", /unidad/)
})

test("empanadas de pollo muestra las opciones en vez de decir que no están", () => {
  const reply = demoChatReply("dos empanadas de pollo")
  assert.doesNotMatch(reply.texto, /no encontr/i)
  assert.match(reply.texto, /Empanada de pollo/)
  assert.match(reply.texto, /Napolitana de Pollo/)
})
