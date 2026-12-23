import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const { searchCustomersByName, searchCustomersByPhone } = vi.hoisted(() => ({
  searchCustomersByName: vi.fn(),
  searchCustomersByPhone: vi.fn(),
}))

vi.mock("@/lib/database", () => ({
  searchCustomersByName,
  searchCustomersByPhone,
}))

import { GET } from "./route"

const juanRene = {
  id: 22,
  nombre: "Juan",
  apellido: "Rene",
  telefono: "3435550101",
  direccion: "Las Americas 450",
  calle: "Las Americas",
  numero_calle: "450",
  piso: null,
  departamento: null,
  fecha_creacion: new Date("2026-12-21T22:58:19.647Z"),
  fecha_actualizacion: new Date("2026-12-21T22:58:19.647Z"),
}

function request(query: string) {
  return new NextRequest(`http://localhost/api/customers/search?${query}`)
}

describe("GET /api/customers/search", () => {
  beforeEach(() => {
    searchCustomersByName.mockReset()
    searchCustomersByPhone.mockReset()
  })

  it("devuelve vacío si no hay término", async () => {
    const response = await GET(request(""))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([])
    expect(searchCustomersByName).not.toHaveBeenCalled()
    expect(searchCustomersByPhone).not.toHaveBeenCalled()
  })

  it("busca por nombre con el término completo, incluido el orden invertido", async () => {
    searchCustomersByName.mockResolvedValue([juanRene])

    const response = await GET(request("q=rene%20juan&type=name"))
    const payload = await response.json()

    expect(searchCustomersByName).toHaveBeenCalledWith("rene juan")
    expect(searchCustomersByPhone).not.toHaveBeenCalled()
    expect(response.status).toBe(200)
    expect(payload).toEqual([
      {
        id: 22,
        nombre: "Juan",
        apellido: "Rene",
        telefono: "3435550101",
        direccion: "Las Americas 450",
        calle: "Las Americas",
        numero_calle: "450",
        piso: "",
        departamento: "",
        fecha_creacion: "2026-12-21T22:58:19.647Z",
        fecha_actualizacion: "2026-12-21T22:58:19.647Z",
      },
    ])
  })

  it("encuentra por apellido a un cliente sin nombre", async () => {
    searchCustomersByName.mockResolvedValue([
      {
        ...juanRene,
        id: 88,
        nombre: "",
        apellido: "Klug",
      },
    ])

    const response = await GET(request("q=klug&type=name"))
    const payload = await response.json()

    expect(searchCustomersByName).toHaveBeenCalledWith("klug")
    expect(response.status).toBe(200)
    expect(payload).toEqual([
      expect.objectContaining({
        id: 88,
        nombre: "",
        apellido: "Klug",
      }),
    ])
  })

  it("sigue buscando por teléfono cuando type=phone", async () => {
    searchCustomersByPhone.mockResolvedValue([juanRene])

    const response = await GET(request("q=3435550101&type=phone"))

    expect(searchCustomersByPhone).toHaveBeenCalledWith("3435550101", false)
    expect(searchCustomersByName).not.toHaveBeenCalled()
    expect(response.status).toBe(200)
    expect(await response.json()).toHaveLength(1)
  })
})
