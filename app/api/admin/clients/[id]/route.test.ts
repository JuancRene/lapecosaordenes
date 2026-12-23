import { beforeEach, describe, expect, it, vi } from "vitest"

const { getDatabase } = vi.hoisted(() => ({
  getDatabase: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ getDatabase }))

import { PUT } from "./route"

function sqlCall(sql: ReturnType<typeof vi.fn>, index: number) {
  const call = sql.mock.calls[index] as unknown as [TemplateStringsArray, ...unknown[]]
  return { query: call[0].join("?"), values: call.slice(1) }
}

function makePut(id: string, body: Record<string, unknown>) {
  return PUT(
    new Request(`http://localhost/api/admin/clients/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  )
}

describe("PUT /api/admin/clients/[id]", () => {
  beforeEach(() => {
    getDatabase.mockReset()
  })

  it("guarda nombre vacío cuando se edita un cliente solo con apellido", async () => {
    const sql = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
    getDatabase.mockReturnValue(sql)

    const response = await makePut("88", {
      nombre: "  ",
      apellido: "Klug",
      telefono: "3434716663",
    })

    expect(response.status).toBe(200)
    const updateCall = sqlCall(sql, 1)
    expect(updateCall.query).toContain("UPDATE clientes")
    expect(updateCall.values).toContain("")
    expect(updateCall.values).toContain("Klug")
    expect(updateCall.values).not.toContain("Sin nombre")
  })

  it("actualiza clientes y sincroniza nombre, apellido y teléfono en pedidos vinculados sin tocar la dirección", async () => {
    const sql = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id_pedido: 10 }, { id_pedido: 11 }])
    getDatabase.mockReturnValue(sql)

    const response = await makePut("88", {
      nombre: "Ana",
      apellido: "Pérez",
      telefono: "  3434716663  ",
      calle: "San Martin",
      numero_calle: "100",
      piso: "2",
      departamento: "B",
    })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload).toEqual({ success: true, updatedOrders: 2 })

    const clientUpdate = sqlCall(sql, 1)
    expect(clientUpdate.query).toContain("UPDATE clientes")
    expect(clientUpdate.values).toEqual(expect.arrayContaining(["Ana", "Pérez", "3434716663"]))

    const orderUpdate = sqlCall(sql, 2)
    expect(orderUpdate.query).toContain("UPDATE pedidos")
    expect(orderUpdate.query).toContain("nombre_cliente")
    expect(orderUpdate.query).toContain("apellido_cliente")
    expect(orderUpdate.query).toContain("telefono_cliente")
    expect(orderUpdate.query).toContain("WHERE id_cliente")
    expect(orderUpdate.query).not.toMatch(/\bcalle\b/)
    expect(orderUpdate.query).not.toMatch(/\bnumero_calle\b/)
    expect(orderUpdate.query).not.toMatch(/\bpiso\b/)
    expect(orderUpdate.query).not.toMatch(/\bdepartamento\b/)
    expect(orderUpdate.query).not.toMatch(/\bdireccion\b/)
    expect(orderUpdate.values).toEqual(["Ana", "Pérez", "3434716663", 88])
  })

  it("si se borra el nombre, deja nombre_cliente vacío en los pedidos vinculados", async () => {
    const sql = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id_pedido: 21 }])
    getDatabase.mockReturnValue(sql)

    const response = await makePut("88", {
      nombre: "   ",
      apellido: "Klug",
      telefono: "3434716663",
    })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.updatedOrders).toBe(1)

    const orderUpdate = sqlCall(sql, 2)
    expect(orderUpdate.query).toContain("UPDATE pedidos")
    expect(orderUpdate.values[0]).toBe("")
    expect(orderUpdate.values[0]).not.toBe("Sin nombre")
    expect(orderUpdate.values).not.toContain("Sin nombre")
  })

  it("guarda apellido vacío como null en pedidos, igual que el resto de las altas", async () => {
    const sql = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
    getDatabase.mockReturnValue(sql)

    const response = await makePut("88", {
      nombre: "Ana",
      apellido: "  ",
      telefono: "3434716663",
    })

    expect(response.status).toBe(200)
    const orderUpdate = sqlCall(sql, 2)
    expect(orderUpdate.values[1]).toBeNull()
  })

  it("si el teléfono está duplicado, no actualiza clientes ni pedidos", async () => {
    const sql = vi.fn().mockResolvedValueOnce([{ id: 9, nombre: "Luis", apellido: "Gómez" }])
    getDatabase.mockReturnValue(sql)

    const response = await makePut("88", {
      nombre: "Ana",
      apellido: "Pérez",
      telefono: "3434716663",
    })
    const payload = await response.json()

    expect(response.status).toBe(409)
    expect(payload.error).toBe("duplicate_phone")
    expect(sql).toHaveBeenCalledTimes(1)
    expect(sqlCall(sql, 0).query).toContain("SELECT id, nombre, apellido FROM clientes")
    expect(sql.mock.calls.some((call) => String((call[0] as TemplateStringsArray).join("?")).includes("UPDATE"))).toBe(
      false,
    )
  })
})
