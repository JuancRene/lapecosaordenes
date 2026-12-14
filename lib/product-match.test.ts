// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { compactCatalog, queryTokens, rankProducts, singularize } from "./product-match.ts"
import type { CatalogProduct } from "./order-draft.ts"

const carta: CatalogProduct[] = [
  { id: 31, nombre: "Empanada de carne", categoria: "Empanadas", precio: 900, tipoPrecio: "unidad" },
  { id: 33, nombre: "Empanada de pollo", categoria: "Empanadas y tartas", precio: 1100, tipoPrecio: "unidad" },
  { id: 34, nombre: "Napolitana de Pollo", categoria: "Empanadas y tartas", precio: 24000, tipoPrecio: "kilo", permiteUnidad: true },
  { id: 35, nombre: "Milanesa de pollo", categoria: "Milanesas", precio: 9800, tipoPrecio: "unidad" },
  { id: 12, nombre: "Pollo al horno", categoria: "Pollo", precio: 8900, tipoPrecio: "unidad" },
]

test("el plural y la tilde no cambian la palabra", () => {
  assert.equal(singularize("napolitanas"), "napolitana")
  assert.equal(singularize("empanadas"), "empanada")
  assert.deepEqual(queryTokens("Napólitanas de pollo"), ["napolitana", "pollo"])
})

test("napolitanas de pollo encuentra Napolitana de Pollo", () => {
  const hits = rankProducts("napolitanas de pollo", carta)
  assert.equal(hits[0]?.id, 34)
  assert.equal(hits.some((item) => item.id === 31), false)
})

test("empanadas de pollo no viene vacío y ofrece las que se parecen", () => {
  const hits = rankProducts("empanadas de pollo", carta)
  const ids = hits.map((item) => item.id)
  assert.ok(ids.includes(33))
  assert.ok(ids.includes(34))
  assert.equal(ids.includes(31), false)
})

test("milanga encuentra la milanesa", () => {
  const hits = rankProducts("milanga", carta)
  assert.equal(hits[0]?.id, 35)
})

test("un typo corto igual llega a la napolitana", () => {
  const hits = rankProducts("napolitna de pollo", carta)
  assert.equal(hits[0]?.id, 34)
})

test("la carta chica entra compacta en el prompt", () => {
  const text = compactCatalog(carta)
  assert.match(text, /34 \| Napolitana de Pollo \| Empanadas y tartas \| kg o unidad \| 24000/)
  assert.equal(compactCatalog(Array.from({ length: 401 }, (_, index) => carta[0] && { ...carta[0], id: index })), null)
})
