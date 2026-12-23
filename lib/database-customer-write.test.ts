import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock } = vi.hoisted(() => {
  const sqlMock = Object.assign(vi.fn(), {
    query: vi.fn(),
    transaction: vi.fn(),
  })
  return { sqlMock }
})

vi.mock("@neondatabase/serverless", () => ({
  neon: () => sqlMock,
}))

process.env.DATABASE_URL = "postgres://test"

import { createOrUpdateCustomer, updateCustomer } from "./database"

function lastCall() {
  const call = sqlMock.mock.calls.at(-1) as unknown as [TemplateStringsArray, ...unknown[]]
  return { query: call[0].join("?"), values: call.slice(1) }
}

describe("alta y edición de clientes", () => {
  beforeEach(() => {
    sqlMock.mockReset()
    sqlMock.query.mockReset()
  })

  it("inserta nombre vacío cuando solo hay apellido", async () => {
    sqlMock.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join("?")
      if (query.includes("SELECT * FROM clientes WHERE telefono")) return Promise.resolve([])
      return Promise.resolve([{ id: 88, nombre: "", apellido: "Klug", telefono: "3434716663" }])
    })

    await createOrUpdateCustomer({
      nombre: "  ",
      apellido: "Klug",
      telefono: "3434716663",
      direccion: "",
    })

    const insert = lastCall()
    expect(insert.query).toContain("INSERT INTO clientes")
    expect(insert.values[0]).toBe("")
    expect(insert.values[1]).toBe("Klug")
    expect(insert.values).not.toContain("Sin nombre")
  })

  it("actualiza un cliente existente sin inventar un nombre", async () => {
    sqlMock.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join("?")
      if (query.includes("SELECT * FROM clientes WHERE telefono")) {
        return Promise.resolve([{ id: 88, nombre: "Ana", apellido: "Klug", telefono: "3434716663" }])
      }
      return Promise.resolve([{ id: 88, nombre: "Ana", apellido: "Klug", telefono: "3434716663" }])
    })

    await createOrUpdateCustomer({
      nombre: "",
      apellido: "Klug",
      telefono: "3434716663",
      direccion: "",
    })

    const update = lastCall()
    expect(update.query).toContain("UPDATE clientes")
    expect(update.values[0]).toBe("")
    expect(update.values).not.toContain("Sin nombre")
  })

  it("al editar por id guarda nombre vacío y no el placeholder", async () => {
    sqlMock.mockResolvedValue([{ id: 88, nombre: "", apellido: "Klug" }])

    await updateCustomer(88, {
      nombre: "",
      apellido: "Klug",
      telefono: "3434716663",
      direccion: "",
    })

    const update = lastCall()
    expect(update.query).toContain("UPDATE clientes")
    expect(update.values[0]).toBe("")
    expect(update.values[1]).toBe("Klug")
    expect(update.values).not.toContain("Sin nombre")
  })
})
