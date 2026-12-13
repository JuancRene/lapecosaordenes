import assert from "node:assert/strict"
import test from "node:test"
import {
  KITCHEN_ATTENTION_MS,
  KITCHEN_LATE_MS,
  KITCHEN_POLL_MAX_MS,
  KITCHEN_POLL_MS,
  compareKitchenOrders,
  elapsedMs,
  findNewOrderIds,
  formatElapsed,
  isOpenKitchenOrder,
  isUnchangedKitchenPayload,
  kitchenPace,
  nextPollDelay,
  normalizePresentedRevision,
  pruneFreshUntil,
  revisionMatches,
} from "./kitchen-live.ts"

test("completado y cancelado no quedan en cocina", () => {
  assert.equal(isOpenKitchenOrder("pendiente"), true)
  assert.equal(isOpenKitchenOrder(" En_Cocina "), true)
  assert.equal(isOpenKitchenOrder("para_retirar"), true)
  assert.equal(isOpenKitchenOrder("para_enviar"), true)
  assert.equal(isOpenKitchenOrder("completado"), false)
  assert.equal(isOpenKitchenOrder("Cancelado"), false)
  assert.equal(isOpenKitchenOrder(""), true)
})

test("la revisión tiene que ser un md5, no texto libre", () => {
  const hash = "a".repeat(32)
  assert.equal(normalizePresentedRevision(`"${hash}"`), hash)
  assert.equal(normalizePresentedRevision(`W/"${hash.toUpperCase()}"`), hash)
  assert.equal(normalizePresentedRevision(`${hash}, "${"b".repeat(32)}"`), hash)
  assert.equal(normalizePresentedRevision("1; drop table pedidos"), null)
  assert.equal(normalizePresentedRevision(""), null)
  assert.equal(revisionMatches(`"${hash}"`, hash), true)
  assert.equal(revisionMatches("b".repeat(32), hash), false)
})

test("una respuesta sin cambios no es una lista", () => {
  assert.equal(isUnchangedKitchenPayload({ unchanged: true, revision: "abc" }), true)
  assert.equal(isUnchangedKitchenPayload([]), false)
  assert.equal(isUnchangedKitchenPayload([{ id_pedido: 1 }]), false)
  assert.equal(isUnchangedKitchenPayload(null), false)
})

test("el primer listado no suena y después solo suenan los id nuevos", () => {
  assert.deepEqual(findNewOrderIds(null, [10, 11]), [])
  assert.deepEqual(findNewOrderIds(new Set<number>(), [10]), [10])
  assert.deepEqual(findNewOrderIds(new Set([10, 11]), [11, 12, 10]), [12])
  assert.deepEqual(findNewOrderIds(new Set([10]), [10]), [])
})

test("si falla la red el intervalo crece y no pasa el tope", () => {
  assert.equal(nextPollDelay(0, () => 0), Math.round(KITCHEN_POLL_MS * 0.85))
  assert.equal(nextPollDelay(0, () => 1), Math.round(KITCHEN_POLL_MS * 1.15))
  assert.equal(nextPollDelay(1, () => 0.5), Math.round(KITCHEN_POLL_MS * 2))
  assert.equal(nextPollDelay(2, () => 0.5), Math.round(KITCHEN_POLL_MS * 4))
  const capped = nextPollDelay(8, () => 1)
  assert.equal(capped, Math.round(KITCHEN_POLL_MAX_MS * 1.15))
  assert.ok(capped <= Math.round(KITCHEN_POLL_MAX_MS * 1.15))
})

test("el tiempo de espera y lo tarde se calculan en minutos", () => {
  const now = Date.parse("2026-12-13T18:30:00.000Z")
  assert.equal(elapsedMs("2026-12-13T18:00:00.000Z", now), 30 * 60 * 1000)
  assert.equal(elapsedMs("no-es-fecha", now), null)
  assert.equal(elapsedMs("2026-12-13T19:00:00.000Z", now), 0)
  assert.equal(formatElapsed(20_000), "recién")
  assert.equal(formatElapsed(5 * 60_000), "5 min")
  assert.equal(formatElapsed(2 * 60 * 60_000), "2 h")
  assert.equal(formatElapsed(90 * 60_000), "1 h 30 min")
  assert.equal(kitchenPace(KITCHEN_ATTENTION_MS - 1), "ok")
  assert.equal(kitchenPace(KITCHEN_ATTENTION_MS), "demorado")
  assert.equal(kitchenPace(KITCHEN_LATE_MS), "tarde")
})

test("los nuevos quedan arriba y el que más espera, después", () => {
  const ordered = [
    { id: 3, elapsed: 40, isNew: false },
    { id: 9, elapsed: 1, isNew: true },
    { id: 1, elapsed: 10, isNew: false },
  ].sort(compareKitchenOrders)
  assert.deepEqual(
    ordered.map((order) => order.id),
    [9, 3, 1],
  )
})

test("el resaltado vence y no se acumula", () => {
  const fresh = new Map<number, number>([
    [1, 100],
    [2, 50],
  ])
  assert.equal(pruneFreshUntil(fresh, 40), null)
  const pruned = pruneFreshUntil(fresh, 50)
  assert.deepEqual(pruned ? [...pruned.keys()] : [], [1])
})
