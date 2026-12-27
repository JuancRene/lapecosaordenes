import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
}))

vi.mock("@neondatabase/serverless", () => ({ neon: () => sqlMock }))

import { POST } from "./route"
import { resetOrderSafetySchemaForTests } from "@/lib/order-safety"

function calls(): string[] {
  return sqlMock.mock.calls.map((call) => {
    const [strings] = call as unknown as [TemplateStringsArray, ...unknown[]]
    return strings.join(" ")
  })
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/orders/bulk-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as Parameters<typeof POST>[0]
}

describe("POST /api/orders/bulk-delete — borrado definitivo", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test.invalid/db"
    resetOrderSafetySchemaForTests()
    sqlMock.mockReset()
    sqlMock.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ")
      if (query.includes("COUNT(*)")) return Promise.resolve([{ count: 2 }])
      return Promise.resolve([])
    })
  })

  it("exige PIN y una fecha válida", async () => {
    const missingPin = await POST(makeRequest({ date: "2026-12-23" }))
    expect(missingPin.status).toBe(403)

    const missingDate = await POST(makeRequest({ adminPin: "123" }))
    expect(missingDate.status).toBe(400)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it("audita cada pedido y después ejecuta DELETE FROM pedidos", async () => {
    const response = await POST(makeRequest({ date: "2026-12-23", adminPin: "123" }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.count).toBe(2)
    expect(payload.message).toContain("eliminado")

    const deletion = calls().find((query) => query.includes("DELETE FROM pedidos"))
    expect(deletion).toBeDefined()
    expect(deletion).toContain("INSERT INTO auditoria_pedidos")
    expect(deletion).toContain("'bulk_delete'")
    expect(deletion).toContain("DELETE FROM detalle_pedido")
    expect(deletion).toContain("AND eliminado_en IS NULL")
    expect(deletion!.indexOf("INSERT INTO auditoria_pedidos")).toBeLessThan(deletion!.indexOf("DELETE FROM detalle_pedido"))
    expect(deletion!.indexOf("DELETE FROM detalle_pedido")).toBeLessThan(deletion!.indexOf("DELETE FROM pedidos"))
    expect(deletion).not.toContain("SET eliminado_en")
  })
})
