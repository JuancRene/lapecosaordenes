import { beforeEach, describe, expect, it, vi } from "vitest"

const { getDatabase } = vi.hoisted(() => ({
  getDatabase: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ getDatabase }))

import { PUT } from "./route"

describe("PUT /api/admin/clients/[id]", () => {
  beforeEach(() => {
    getDatabase.mockReset()
  })

  it("guarda nombre vacío cuando se edita un cliente solo con apellido", async () => {
    const sql = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([])
    getDatabase.mockReturnValue(sql)

    const response = await PUT(
      new Request("http://localhost/api/admin/clients/88", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: "  ",
          apellido: "Klug",
          telefono: "3434716663",
        }),
      }),
      { params: Promise.resolve({ id: "88" }) },
    )

    expect(response.status).toBe(200)
    const updateCall = sql.mock.calls[1] as unknown as [TemplateStringsArray, ...unknown[]]
    expect(updateCall[0].join("?")).toContain("UPDATE clientes")
    expect(updateCall.slice(1)).toContain("")
    expect(updateCall.slice(1)).toContain("Klug")
    expect(updateCall.slice(1)).not.toContain("Sin nombre")
  })
})
