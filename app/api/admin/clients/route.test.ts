import { beforeEach, describe, expect, it, vi } from "vitest"

const { getDatabase } = vi.hoisted(() => ({
  getDatabase: vi.fn(),
}))

vi.mock("@/lib/database", () => ({ getDatabase }))

import { GET } from "./route"

describe("GET /api/admin/clients", () => {
  beforeEach(() => {
    getDatabase.mockReset()
  })

  it("devuelve clientes con dirección nula como texto vacío", async () => {
    const sql = vi.fn().mockResolvedValue([
      {
        id: 1400,
        nombre: "JAVIER",
        apellido: "KLUG",
        telefono: "3434716663",
        direccion: null,
        calle: null,
        numero_calle: null,
        piso: null,
        departamento: null,
        fecha_creacion: new Date("2026-12-21T22:58:19.647Z"),
        fecha_actualizacion: new Date("2026-12-21T22:58:19.647Z"),
      },
    ])
    getDatabase.mockReturnValue(sql)

    const response = await GET()
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload).toEqual([
      {
        id: 1400,
        nombre: "JAVIER",
        apellido: "KLUG",
        telefono: "3434716663",
        direccion: "",
        calle: "",
        numero_calle: "",
        piso: "",
        departamento: "",
        fecha_creacion: "2026-12-21T22:58:19.647Z",
        fecha_actualizacion: "2026-12-21T22:58:19.647Z",
      },
    ])
  })

  it("devuelve nombre vacío cuando el cliente se cargó solo con apellido", async () => {
    const sql = vi.fn().mockResolvedValue([
      {
        id: 88,
        nombre: "",
        apellido: "Klug",
        telefono: "3434716663",
        direccion: null,
        calle: null,
        numero_calle: null,
        piso: null,
        departamento: null,
        fecha_creacion: new Date("2026-12-21T22:58:19.647Z"),
        fecha_actualizacion: new Date("2026-12-21T22:58:19.647Z"),
      },
    ])
    getDatabase.mockReturnValue(sql)

    const response = await GET()
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload[0].nombre).toBe("")
    expect(payload[0].apellido).toBe("Klug")
    expect(payload[0].nombre).not.toBe("Sin nombre")
  })
})
