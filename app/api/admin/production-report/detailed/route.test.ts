import { beforeEach, describe, expect, it, vi } from "vitest"

const getPedidosByDate = vi.fn()

vi.mock("@/lib/database", () => ({
  getPedidosByDate: (...args: unknown[]) => getPedidosByDate(...args),
}))

import { GET } from "./route"

describe("GET /api/admin/production-report/detailed", () => {
  beforeEach(() => {
    getPedidosByDate.mockReset()
    getPedidosByDate.mockResolvedValue([
      {
        id_pedido: 1,
        fecha_retiro: new Date(2026, 11, 24, 11, 0, 0),
        fecha_envio: null,
        items: [],
      },
      {
        id_pedido: 2,
        fecha_retiro: null,
        fecha_envio: new Date(2026, 11, 24, 18, 0, 0),
        items: [],
      },
      {
        id_pedido: 3,
        fecha_retiro: "2026-12-24T14:00:00",
        fecha_envio: null,
        items: [],
      },
    ])
  })

  it("responde 200 y cuenta la mañana aunque la fecha llegue como Date", async () => {
    const response = await GET(
      new Request("http://localhost/api/admin/production-report/detailed?date=2026-12-24&shift=morning") as never,
    )
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.orders.map((order: { id_pedido: number }) => order.id_pedido)).toEqual([1])
  })

  it("responde 200 y cuenta la tarde aunque la fecha llegue como Date", async () => {
    const response = await GET(
      new Request("http://localhost/api/admin/production-report/detailed?date=2026-12-24&shift=afternoon") as never,
    )
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.orders.map((order: { id_pedido: number }) => order.id_pedido)).toEqual([2])
  })

  it("en ambos turnos devuelve también los pedidos fuera de las ventanas", async () => {
    const response = await GET(
      new Request("http://localhost/api/admin/production-report/detailed?date=2026-12-24&shift=both") as never,
    )
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.orders).toHaveLength(3)
  })
})
