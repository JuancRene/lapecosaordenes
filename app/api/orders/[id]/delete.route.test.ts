import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
}))

vi.mock("@neondatabase/serverless", () => ({ neon: () => sqlMock }))

import { DELETE } from "./route"
import { resetOrderSafetySchemaForTests } from "@/lib/order-safety"

function calls(): string[] {
  return sqlMock.mock.calls.map((call) => {
    const [strings] = call as unknown as [TemplateStringsArray, ...unknown[]]
    return strings.join(" ")
  })
}

function makeDeleteRequest(body: unknown) {
  return new Request("http://localhost/api/orders/751", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as Parameters<typeof DELETE>[0]
}

describe("DELETE /api/orders/[id] — borrado definitivo", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test.invalid/db"
    resetOrderSafetySchemaForTests()
    sqlMock.mockReset()
    sqlMock.mockImplementation(() => Promise.resolve([{ id_pedido: 751 }]))
  })

  it("exige PIN de administrador antes de tocar la base", async () => {
    const response = await DELETE(makeDeleteRequest({}), { params: Promise.resolve({ id: "751" }) })
    const payload = await response.json()

    expect(response.status).toBe(403)
    expect(payload.error).toContain("PIN")
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it("audita el pedido y después ejecuta DELETE FROM pedidos", async () => {
    const response = await DELETE(makeDeleteRequest({ adminPin: "123" }), { params: Promise.resolve({ id: "751" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.message).toContain("eliminado definitivamente")

    const deletion = calls().find((query) => query.includes("DELETE FROM pedidos"))
    expect(deletion).toBeDefined()
    expect(deletion).toContain("INSERT INTO auditoria_pedidos")
    expect(deletion).toContain("'delete'")
    expect(deletion).toContain("DELETE FROM detalle_pedido")
    expect(deletion!.indexOf("INSERT INTO auditoria_pedidos")).toBeLessThan(deletion!.indexOf("DELETE FROM pedidos"))
    expect(deletion).not.toContain("SET eliminado_en")
  })

  it("responde 404 si el pedido no existe o ya no está activo", async () => {
    sqlMock.mockImplementation(() => Promise.resolve([]))

    const response = await DELETE(makeDeleteRequest({ adminPin: "123" }), { params: Promise.resolve({ id: "751" }) })
    const payload = await response.json()

    expect(response.status).toBe(404)
    expect(payload.error).toContain("no encontrado")
  })
})
