import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock, state } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  state: { occupiedIds: [] as number[], idHeldByOtherOrder: false },
}))

vi.mock("@neondatabase/serverless", () => ({ neon: () => sqlMock }))
vi.mock("@/lib/database", () => ({ getPedidosWithDetails: vi.fn() }))

import { POST } from "./route"

type Call = { query: string; values: unknown[] }

function calls(): Call[] {
  return sqlMock.mock.calls.map((call) => {
    const [strings, ...values] = call as unknown as [TemplateStringsArray, ...unknown[]]
    return { query: strings.join("?"), values }
  })
}

const cart = [
  {
    produto: { id_produto: 7, tipo_precio: "unidad", precio_unitario: "100" },
    cantidad: 2,
    unidad_venta: "unidad",
  },
]

const baseCustomer = {
  nombre: "Ana",
  apellido: "Pérez",
  telefono: "5551234",
  metodoPago: "efectivo",
}

const deliveryOrder = {
  customer: {
    ...baseCustomer,
    tipoEntrega: "envio",
    calle: "Paraguay",
    numero_calle: "384",
    fechaEnvio: "2026-12-23T10:00",
  },
  cart,
  employeeId: 0,
  vendedorNumero: "12",
  costo_envio: 2000,
}

const pickupOrder = (fechaRetiro: string) => ({
  customer: { ...baseCustomer, tipoEntrega: "retiro", fechaRetiro },
  cart,
  employeeId: 0,
  vendedorNumero: "12",
  costo_envio: 0,
})

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/orders — asignación de ID de pedido", () => {
  beforeEach(() => {
    state.occupiedIds = []
    state.idHeldByOtherOrder = false
    sqlMock.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join("?")
      if (query.includes("INSERT INTO clientes")) return Promise.resolve([{ id: 9 }])
      if (query.includes("BETWEEN")) return Promise.resolve(state.occupiedIds.map((id_pedido) => ({ id_pedido })))
      if (query.includes("SELECT id_pedido FROM pedidos WHERE id_pedido")) {
        return Promise.resolve(state.idHeldByOtherOrder ? [{ id_pedido: values[0] }] : [])
      }
      if (query.includes("INSERT INTO pedidos")) return Promise.resolve([{ id_pedido: values[0] }])
      return Promise.resolve([])
    })
  })

  it("un envío del 23/12 a la mañana usa el rango 1-50, igual que un retiro", async () => {
    const response = await POST(makeRequest(deliveryOrder))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(1)
    const occupancy = calls().find((c) => c.query.includes("BETWEEN"))
    expect(occupancy?.values).toEqual(expect.arrayContaining([1, 50]))
  })

  it("un envío no pisa un pedido del mismo día que ya ocupa ese ID", async () => {
    // Pedidos 1 a 4 del 23/12 a la mañana, incluido un envío que antes no se contaba.
    state.occupiedIds = [1, 2, 3, 4]

    const response = await POST(makeRequest(pickupOrder("2026-12-23T08:30")))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(5)
    expect(calls().some((c) => c.query.includes("DELETE FROM"))).toBe(false)
  })

  it("al buscar IDs ocupados cuenta tanto fecha_retiro como fecha_envio", async () => {
    await POST(makeRequest(pickupOrder("2026-12-23T08:30")))

    const occupancy = calls().find((c) => c.query.includes("BETWEEN"))
    expect(occupancy?.query).toContain("fecha_retiro")
    expect(occupancy?.query).toContain("fecha_envio")
  })

  it("un envío del 23/12 a la tarde usa el rango 51-100", async () => {
    const response = await POST(
      makeRequest({ ...deliveryOrder, customer: { ...deliveryOrder.customer, fechaEnvio: "2026-12-23T16:00" } }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(51)
  })

  it("un retiro del 24/12 a la mañana sigue usando el rango 101-250", async () => {
    const response = await POST(makeRequest(pickupOrder("2026-12-24T09:00")))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(101)
  })
  it("permite crear un pedido sin nombre: guarda vacío y no pisa el nombre de un cliente existente", async () => {
    const { nombre: _omitido, ...sinNombre } = pickupOrder("2026-12-23T08:30").customer
    const response = await POST(makeRequest({ ...pickupOrder("2026-12-23T08:30"), customer: sinNombre }))

    expect(response.status).toBe(200)
    const insertCliente = calls().find((c) => c.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values[0]).toBe("")
    expect(insertCliente?.query).toContain("COALESCE(NULLIF(EXCLUDED.nombre, ''), clientes.nombre)")
    const insertPedido = calls().find((c) => c.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.values).toContain("")
  })

  it("no comparte el registro de cliente cuando el teléfono es el placeholder 0", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    const response = await POST(
      makeRequest({ ...order, customer: { ...order.customer, telefono: "0", nombre: "Clotilde", apellido: "Fernández" } }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(calls().some((call) => call.query.includes("INSERT INTO clientes"))).toBe(false)
    const insertPedido = calls().find((call) => call.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.values[1]).toBeNull()
    expect(insertPedido?.values).toContain("Clotilde")
    expect(insertPedido?.values).toContain("Fernández")
  })

  it("recorta los espacios del nombre", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    await POST(makeRequest({ ...order, customer: { ...order.customer, nombre: "  Ana  " } }))

    const insertCliente = calls().find((c) => c.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values[0]).toBe("Ana")
  })
})
