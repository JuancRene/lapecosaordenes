import { beforeEach, describe, expect, it, vi } from "vitest"

const { updatePedidosEstado } = vi.hoisted(() => ({
  updatePedidosEstado: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ updatePedidosEstado }))

import { PATCH } from "./route"

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/orders/bulk-status", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as Parameters<typeof PATCH>[0]
}

describe("PATCH /api/orders/bulk-status", () => {
  beforeEach(() => {
    updatePedidosEstado.mockReset()
    updatePedidosEstado.mockResolvedValue(2)
  })

  it("rechaza un estado inválido sin tocar la base", async () => {
    const response = await PATCH(makeRequest({ orderIds: [12, 15], estado: "inexistente" }))
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("estado")
    expect(updatePedidosEstado).not.toHaveBeenCalled()
  })

  it("rechaza una lista vacía o con ids inválidos", async () => {
    const empty = await PATCH(makeRequest({ orderIds: [], estado: "completado" }))
    const invalid = await PATCH(makeRequest({ orderIds: [0, -3], estado: "completado" }))

    expect(empty.status).toBe(400)
    expect(invalid.status).toBe(400)
    expect(updatePedidosEstado).not.toHaveBeenCalled()
  })

  it("acepta los estados del flujo y devuelve la cantidad actualizada", async () => {
    const response = await PATCH(
      makeRequest({
        orderIds: [12, 15, 12],
        estado: "Completado",
        id_empleado_editor: 4,
        nombre_empleado_editor: "Ana",
        adminPin: "123",
      }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.count).toBe(2)
    expect(updatePedidosEstado).toHaveBeenCalledWith([12, 15], "completado", { id: 4, nombre: "Ana" })
  })

  it.each(["pendiente", "completado", "cancelado", "en cocina"])("acepta el estado %s", async (estado) => {
    const response = await PATCH(makeRequest({ orderIds: [8], estado }))

    expect(response.status).toBe(200)
    expect(updatePedidosEstado).toHaveBeenCalledWith([8], estado, { id: null, nombre: null })
  })
})
