import { beforeEach, describe, expect, it, vi } from "vitest"

const { getAuditoriaPedido } = vi.hoisted(() => ({
  getAuditoriaPedido: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ getAuditoriaPedido }))

import { GET } from "./route"

describe("GET /api/orders/[id]/history", () => {
  beforeEach(() => {
    getAuditoriaPedido.mockReset()
  })

  it("cuenta en español qué cambió y cuándo", async () => {
    getAuditoriaPedido.mockResolvedValue([
      {
        id: 4,
        id_pedido: 21,
        accion: "editado",
        resumen: "cambió cliente, 2 productos, total $15.000 → $18.000",
        fecha: "2026-12-21T20:30:00.000Z",
        datos_antes: { total: 15000 },
        datos_despues: { total: 18000 },
      },
    ])

    const response = await GET(new Request("http://localhost/api/orders/21/history") as Parameters<typeof GET>[0], {
      params: Promise.resolve({ id: "21" }),
    })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(getAuditoriaPedido).toHaveBeenCalledWith(21)
    expect(payload.entries[0].texto).toBe(
      "Editado el 21/12 17:30 — cambió cliente, 2 productos, total $15.000 → $18.000",
    )
  })

  it("rechaza un id inválido", async () => {
    const response = await GET(new Request("http://localhost/api/orders/0/history") as Parameters<typeof GET>[0], {
      params: Promise.resolve({ id: "0" }),
    })
    expect(response.status).toBe(400)
    expect(getAuditoriaPedido).not.toHaveBeenCalled()
  })
})
