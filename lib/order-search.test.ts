import { describe, expect, it } from "vitest"
import { filterOrdersBySearch, orderMatchesSearch } from "./order-search"

const order501 = {
  id_pedido: 501,
  nombre_cliente: "Juan",
  apellido_cliente: "Rene",
  telefono_cliente: "3434001111",
}

const order10 = {
  id_pedido: 10,
  nombre_cliente: "Ana",
  apellido_cliente: "Gómez",
  telefono_cliente: "3435019999",
}

const orders = [order501, order10]

describe("búsqueda de pedidos", () => {
  it("encuentra el pedido #501 y no un pedido cuyo teléfono contiene 501", () => {
    expect(orderMatchesSearch(order501, "501")).toBe(true)
    expect(orderMatchesSearch(order10, "501")).toBe(false)
    expect(filterOrdersBySearch(orders, "501").map((order) => order.id_pedido)).toEqual([501])
  })

  it("sigue encontrando por nombre y apellido, en cualquier orden y sin tildes", () => {
    expect(orderMatchesSearch(order501, "juan")).toBe(true)
    expect(orderMatchesSearch(order501, "rene")).toBe(true)
    expect(orderMatchesSearch(order501, "juan rene")).toBe(true)
    expect(orderMatchesSearch(order501, "rene juan")).toBe(true)
    expect(orderMatchesSearch(order10, "gomez")).toBe(true)
    expect(orderMatchesSearch(order10, "Gómez")).toBe(true)
    expect(orderMatchesSearch(order501, "ana")).toBe(false)
  })

  it("no usa el teléfono aunque el término coincida con él", () => {
    expect(orderMatchesSearch(order10, "3435019999")).toBe(false)
    expect(orderMatchesSearch(order10, "343501")).toBe(false)
    expect(filterOrdersBySearch(orders, "3435019999")).toEqual([])
  })

  it("acepta el número con ceros a la izquierda o con #", () => {
    expect(orderMatchesSearch(order501, "0501")).toBe(true)
    expect(orderMatchesSearch(order501, "#501")).toBe(true)
    expect(orderMatchesSearch(order10, "0010")).toBe(true)
  })
})
