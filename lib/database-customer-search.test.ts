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

import { searchCustomersByName } from "./database"

const juanRene = {
  id: 22,
  nombre: "Juan",
  apellido: "Rene",
  telefono: "3435550101",
  direccion: "Las Americas 450",
  calle: "Las Americas",
  numero_calle: "450",
  piso: "2",
  departamento: "B",
  fecha_creacion: "2026-12-21T22:58:19.647Z",
  fecha_actualizacion: "2026-12-21T22:58:19.647Z",
}

describe("searchCustomersByName", () => {
  beforeEach(() => {
    sqlMock.mockReset()
    sqlMock.query.mockReset()
  })

  it("busca cada palabra en cualquier orden sobre nombre, apellido, teléfono y dirección", async () => {
    sqlMock.query.mockResolvedValue([juanRene])

    const results = await searchCustomersByName("rene juan")

    expect(results).toEqual([juanRene])
    expect(sqlMock.query).toHaveBeenCalledTimes(1)

    const [query, params] = sqlMock.query.mock.calls[0] as [string, string[]]
    expect(params).toEqual(["rene", "juan"])
    expect(query).toContain("AND")
    expect(query).toContain("nombre")
    expect(query).toContain("apellido")
    expect(query).toContain("telefono")
    expect(query).toContain("direccion")
    expect(query).toContain("calle")
    expect(query).toContain("translate")
    expect(query).toContain("LIMIT 10")
  })

  it("normaliza tildes y espacios antes de consultar", async () => {
    sqlMock.query.mockResolvedValue([juanRene])

    await searchCustomersByName("Juan   René")

    const [, params] = sqlMock.query.mock.calls[0] as [string, string[]]
    expect(params).toEqual(["juan", "rene"])
  })

  it("no consulta la base si el término queda vacío", async () => {
    await expect(searchCustomersByName("   ")).resolves.toEqual([])
    expect(sqlMock.query).not.toHaveBeenCalled()
  })

  it("encuentra por apellido a un cliente sin nombre", async () => {
    const soloApellido = { ...juanRene, id: 88, nombre: "", apellido: "Klug" }
    sqlMock.query.mockResolvedValue([soloApellido])

    await expect(searchCustomersByName("klug")).resolves.toEqual([soloApellido])
    const [, params] = sqlMock.query.mock.calls[0] as [string, string[]]
    expect(params).toEqual(["klug"])
  })

  it("descarta filas que no cumplen todas las palabras", async () => {
    sqlMock.query.mockResolvedValue([
      juanRene,
      { ...juanRene, id: 99, nombre: "Pedro", apellido: "Lopez", direccion: "Otra calle" },
    ])

    await expect(searchCustomersByName("juan rene")).resolves.toEqual([juanRene])
  })
})
