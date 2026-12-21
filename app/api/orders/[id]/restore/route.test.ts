import { beforeEach, describe, expect, it, vi } from "vitest"

const { restorePedido } = vi.hoisted(() => ({
  restorePedido: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ restorePedido }))

import { POST } from "./route"

describe("POST /api/orders/[id]/restore", () => {
  beforeEach(() => {
    restorePedido.mockReset()
  })

  it("restaura el pedido con un clic", async () => {
    restorePedido.mockResolvedValue(true)
    const response = await POST(
      new Request("http://localhost/api/orders/15/restore", { method: "POST" }) as Parameters<typeof POST>[0],
      { params: Promise.resolve({ id: "15" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.id_pedido).toBe(15)
    expect(restorePedido).toHaveBeenCalledWith(15)
  })

  it("avisa si el pedido no está en la papelera", async () => {
    restorePedido.mockResolvedValue(false)
    const response = await POST(
      new Request("http://localhost/api/orders/15/restore", { method: "POST" }) as Parameters<typeof POST>[0],
      { params: Promise.resolve({ id: "15" }) },
    )
    expect(response.status).toBe(404)
  })
})
