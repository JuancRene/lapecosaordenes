import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const { createOrUpdateCustomer, getAllCustomers } = vi.hoisted(() => ({
  createOrUpdateCustomer: vi.fn(),
  getAllCustomers: vi.fn(),
}))

vi.mock("@/lib/database", () => ({
  createOrUpdateCustomer,
  getAllCustomers,
}))

import { POST } from "./route"

function request(body: unknown) {
  return new NextRequest("http://localhost/api/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/customers", () => {
  beforeEach(() => {
    createOrUpdateCustomer.mockReset()
    getAllCustomers.mockReset()
    createOrUpdateCustomer.mockResolvedValue({
      id: 88,
      nombre: "",
      apellido: "Klug",
      telefono: "3434716663",
    })
  })

  it("guarda nombre vacío cuando el cliente se crea solo con apellido", async () => {
    const response = await POST(
      request({
        nombre: "   ",
        apellido: "Klug",
        telefono: "3434716663",
      }),
    )

    expect(response.status).toBe(200)
    expect(createOrUpdateCustomer).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: "",
        apellido: "Klug",
        telefono: "3434716663",
      }),
    )
    expect(createOrUpdateCustomer.mock.calls[0][0].nombre).not.toBe("Sin nombre")
  })

  it("guarda nombre vacío si el campo no viene", async () => {
    await POST(
      request({
        apellido: "Klug",
        telefono: "3434716663",
      }),
    )

    expect(createOrUpdateCustomer).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: "",
        apellido: "Klug",
      }),
    )
  })
})
