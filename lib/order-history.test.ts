import { describe, expect, it } from "vitest"
import {
  filterHistoryOrders,
  historyOrderMatchesSearch,
  isActiveOrderStatus,
  isHistoryOrderStatus,
  sortHistoryOrders,
  summarizeFilteredHistoryOrders,
  summarizeHistoryOrders,
  type HistoryOrder,
} from "./order-history"

const completedPickup: HistoryOrder = {
  id_pedido: 12,
  nombre_cliente: "José",
  apellido_cliente: "Pérez",
  telefono_cliente: "3434716663",
  tipo_pedido: "retiro",
  estado: "Completado",
  fecha: "2026-12-20T10:00:00",
  hora_creacion: "2026-12-20T09:00:00",
  fecha_retiro: "2026-12-23T11:00:00.000Z",
  fecha_envio: null,
}

const cancelledDelivery: HistoryOrder = {
  id_pedido: 45,
  nombre_cliente: "Ana",
  apellido_cliente: "Gómez",
  telefono_cliente: "3435550000",
  tipo_pedido: "envio",
  estado: "cancelado",
  fecha: "2026-12-21T18:00:00",
  hora_creacion: "2026-12-21T17:30:00",
  fecha_retiro: null,
  fecha_envio: "2026-12-24T18:00:00.000Z",
}

const pendingPickup: HistoryOrder = {
  id_pedido: 8,
  nombre_cliente: "Luis",
  apellido_cliente: "Díaz",
  telefono_cliente: "3434000000",
  tipo_pedido: "retiro",
  estado: "pendiente",
  fecha: "2026-12-22T10:00:00",
  hora_creacion: "2026-12-22T09:00:00",
  fecha_retiro: "2026-12-23T08:30:00.000Z",
}

const afternoonCompleted: HistoryOrder = {
  id_pedido: 90,
  nombre_cliente: "María",
  apellido_cliente: "Lopez",
  telefono_cliente: "3434111222",
  tipo_pedido: "retiro",
  estado: "completado",
  fecha: "2026-12-22T16:00:00",
  hora_creacion: "2026-12-22T15:00:00",
  fecha_retiro: "2026-12-23T18:00:00.000Z",
}

const orders = [completedPickup, cancelledDelivery, pendingPickup, afternoonCompleted]

describe("clasificación de estados", () => {
  it("reconoce completado y cancelado sin importar mayúsculas", () => {
    expect(isHistoryOrderStatus("completado")).toBe(true)
    expect(isHistoryOrderStatus("Completado")).toBe(true)
    expect(isHistoryOrderStatus(" CANCELADO ")).toBe(true)
    expect(isHistoryOrderStatus("Cancelado")).toBe(true)
  })

  it("deja como activos los estados del flujo de trabajo", () => {
    expect(isActiveOrderStatus("pendiente")).toBe(true)
    expect(isActiveOrderStatus("en cocina")).toBe(true)
    expect(isActiveOrderStatus("para retirar")).toBe(true)
    expect(isHistoryOrderStatus("pendiente")).toBe(false)
    expect(isActiveOrderStatus("completado")).toBe(false)
    expect(isActiveOrderStatus("Cancelado")).toBe(false)
  })
})

describe("búsqueda del historial", () => {
  it("encuentra por número de pedido con o sin ceros", () => {
    expect(historyOrderMatchesSearch(completedPickup, "12")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "0012")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "#0012")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "45")).toBe(false)
  })

  it("encuentra por nombre o apellido en cualquier orden y sin tildes", () => {
    expect(historyOrderMatchesSearch(completedPickup, "perez")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "jose perez")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "perez jose")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "gomez")).toBe(false)
  })

  it("encuentra por teléfono", () => {
    expect(historyOrderMatchesSearch(completedPickup, "3434716663")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "716663")).toBe(true)
    expect(historyOrderMatchesSearch(completedPickup, "3435550000")).toBe(false)
  })
})

describe("filtrado del historial", () => {
  it("incluye solo completados y cancelados", () => {
    const history = filterHistoryOrders(orders)
    expect(history.map((order) => order.id_pedido)).toEqual([12, 45, 90])
  })

  it("filtra por estado, tipo, fecha de entrega y turno", () => {
    expect(filterHistoryOrders(orders, { status: "completado" }).map((order) => order.id_pedido)).toEqual([12, 90])
    expect(filterHistoryOrders(orders, { status: "cancelado" }).map((order) => order.id_pedido)).toEqual([45])
    expect(filterHistoryOrders(orders, { type: "retiro" }).map((order) => order.id_pedido)).toEqual([12, 90])
    expect(filterHistoryOrders(orders, { type: "envio" }).map((order) => order.id_pedido)).toEqual([45])
    expect(filterHistoryOrders(orders, { date: "2026-12-23" }).map((order) => order.id_pedido)).toEqual([12, 90])
    expect(filterHistoryOrders(orders, { date: "2026-12-24" }).map((order) => order.id_pedido)).toEqual([45])
    expect(filterHistoryOrders(orders, { shift: "morning" }).map((order) => order.id_pedido)).toEqual([12])
    expect(filterHistoryOrders(orders, { shift: "afternoon" }).map((order) => order.id_pedido)).toEqual([45, 90])
  })

  it("combina búsqueda con el resto de los filtros", () => {
    expect(
      filterHistoryOrders(orders, {
        status: "completado",
        type: "retiro",
        search: "lopez",
        date: "2026-12-23",
        shift: "afternoon",
      }).map((order) => order.id_pedido),
    ).toEqual([90])
  })
})

describe("orden y resumen", () => {
  it("ordena por más recientes, fecha de entrega o número", () => {
    const history = filterHistoryOrders(orders)
    expect(sortHistoryOrders(history, "recent").map((order) => order.id_pedido)).toEqual([90, 45, 12])
    expect(sortHistoryOrders(history, "delivery").map((order) => order.id_pedido)).toEqual([45, 90, 12])
    expect(sortHistoryOrders(history, "number").map((order) => order.id_pedido)).toEqual([90, 45, 12])
  })

  it("cuenta el total, los completados y los cancelados", () => {
    expect(summarizeHistoryOrders(orders)).toEqual({ total: 3, completed: 2, cancelled: 1 })
  })

  it("cuenta las tarjetas según fecha, turno, tipo y búsqueda, sin recortar por estado", () => {
    expect(summarizeFilteredHistoryOrders(orders, { date: "2026-12-23" })).toEqual({
      total: 2,
      completed: 2,
      cancelled: 0,
    })
    expect(summarizeFilteredHistoryOrders(orders, { date: "2026-12-24" })).toEqual({
      total: 1,
      completed: 0,
      cancelled: 1,
    })
    expect(summarizeFilteredHistoryOrders(orders, { shift: "afternoon" })).toEqual({
      total: 2,
      completed: 1,
      cancelled: 1,
    })
    expect(summarizeFilteredHistoryOrders(orders, { type: "retiro", search: "lopez" })).toEqual({
      total: 1,
      completed: 1,
      cancelled: 0,
    })
    expect(
      summarizeFilteredHistoryOrders(orders, {
        date: "2026-12-23",
        shift: "morning",
        type: "retiro",
      }),
    ).toEqual({ total: 1, completed: 1, cancelled: 0 })
  })
})
