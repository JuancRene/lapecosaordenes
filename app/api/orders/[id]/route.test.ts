import { beforeEach, describe, expect, it, vi } from "vitest"
import { PUT } from "./route"

const { neonMock, getPedidoWithDetailsMock, transactionMock } = vi.hoisted(() => ({
  neonMock: vi.fn(),
  getPedidoWithDetailsMock: vi.fn(),
  transactionMock: vi.fn(),
}))

vi.mock("@neondatabase/serverless", () => ({ neon: neonMock }))
vi.mock("@/lib/database", () => ({
  deletePedido: vi.fn(),
  updatePedidoEstado: vi.fn(),
  getPedidoWithDetails: getPedidoWithDetailsMock,
}))

const validOrder = {
  nombre_cliente: "Ana",
  apellido_cliente: "Pérez",
  telefono_cliente: "5551234",
  vendedor_numero: "12",
  tipo_pedido: "retiro",
  estado: "pendiente",
  metodo_pago: "efectivo",
  total: 999,
  costo_envio: 0,
  detalles: [
    {
      id_produto: 7,
      quantidade: 2,
      preco: 50,
      subtotal: 100,
      unidade_venda: "unidad",
      observacoes: "sin sal",
    },
  ],
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/orders/21", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as Parameters<typeof PUT>[0]
}

describe("PUT /api/orders/[id] — edición de pedidos", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test.invalid/db"
    transactionMock.mockResolvedValue([])
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray) => {
          const query = strings.join(" ")
          if (query.includes("FROM pedidos")) return Promise.resolve([{ id_cliente: 4, id_empleado: null, vendedor_numero: null }])
          if (query.includes("SELECT id FROM clientes WHERE telefono")) return Promise.resolve([])
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })
    getPedidoWithDetailsMock.mockResolvedValue({ order: { id_pedido: 21 }, details: [{ id_produto: 7 }] })
  })

  it("rechaza identificadores inválidos antes de consultar la base", async () => {
    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "0" }) })

    expect(response.status).toBe(400)
    expect(neonMock).not.toHaveBeenCalled()
  })

  it("rechaza edición con detalles inválidos sin persistir cambios", async () => {
    const response = await PUT(
      makeRequest({ ...validOrder, detalles: [{ ...validOrder.detalles[0], quantidade: -1 }] }),
      { params: Promise.resolve({ id: "21" }) },
    )

    expect(response.status).toBe(400)
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("guarda cliente, pedido y productos en una transacción y recalcula el total", async () => {
    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.order.id_pedido).toBe(21)
    expect(transactionMock).toHaveBeenCalledOnce()
    expect(transactionMock.mock.calls[0][0]).toHaveLength(4)
    expect(getPedidoWithDetailsMock).toHaveBeenCalledWith(21)
  })

  it.each(["0", "12", "007"])("acepta el número de vendedor %s", async (vendedor_numero) => {
    const response = await PUT(makeRequest({ ...validOrder, vendedor_numero }), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(200)
    expect(transactionMock).toHaveBeenCalledOnce()
  })

  it.each(["abc", "-1", "1.5", "12a"])("rechaza el número de vendedor inválido %s", async (vendedor_numero) => {
    const response = await PUT(makeRequest({ ...validOrder, vendedor_numero }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("número de vendedor")
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("permite que el empleado con ID 0 edite el pedido", async () => {
    const response = await PUT(
      makeRequest({ ...validOrder, id_empleado_editor: 0, nombre_empleado_editor: "FACUNDO" }),
      { params: Promise.resolve({ id: "21" }) },
    )

    expect(response.status).toBe(200)
    expect(transactionMock).toHaveBeenCalledOnce()
  })

  it("rechaza un ID de empleado editor negativo", async () => {
    const response = await PUT(makeRequest({ ...validOrder, id_empleado_editor: -1 }), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(400)
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("permite guardar un pedido sin nombre de cliente", async () => {
    const response = await PUT(makeRequest({ ...validOrder, nombre_cliente: "" }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(transactionMock).toHaveBeenCalledTimes(1)
  })

  it("permite guardar si no viene el campo nombre", async () => {
    const { nombre_cliente: _omitido, ...sinNombre } = validOrder
    const response = await PUT(makeRequest(sinNombre), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(200)
  })

  it("sigue exigiendo el teléfono", async () => {
    const response = await PUT(makeRequest({ ...validOrder, telefono_cliente: "  " }), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(400)
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("rechaza un nombre demasiado largo", async () => {
    const response = await PUT(makeRequest({ ...validOrder, nombre_cliente: "a".repeat(101) }), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(400)
  })

  function mockWithPhoneOwner(phoneOwnerId: number | null) {
    const calls: Array<{ query: string; values: unknown[] }> = []
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
          const query = strings.join(" ")
          calls.push({ query, values })
          if (query.includes("FROM pedidos")) return Promise.resolve([{ id_cliente: 4, id_empleado: null, vendedor_numero: null }])
          if (query.includes("SELECT id FROM clientes WHERE telefono")) {
            return Promise.resolve(phoneOwnerId === null ? [] : [{ id: phoneOwnerId }])
          }
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })
    return calls
  }

  it("pasa el pedido al cliente existente si el teléfono ya pertenece a otro cliente", async () => {
    const calls = mockWithPhoneOwner(9)

    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.cliente_reasignado).toBe(true)
    expect(transactionMock).toHaveBeenCalledTimes(1)

    // El pedido queda asociado al cliente 9 (dueño del teléfono)
    const updatePedido = calls.find((c) => c.query.includes("UPDATE pedidos"))
    expect(updatePedido?.values[0]).toBe(9)
    // No se modifica ningún cliente: ni el anterior (4) ni el existente (9)
    expect(calls.some((c) => c.query.includes("UPDATE clientes"))).toBe(false)
  })

  it("mantiene aislado el pedido cuando el teléfono es el placeholder 0", async () => {
    const calls = mockWithPhoneOwner(9)

    const response = await PUT(
      makeRequest({ ...validOrder, telefono_cliente: "0" }),
      { params: Promise.resolve({ id: "21" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.some((call) => call.query.includes("SELECT id FROM clientes WHERE telefono"))).toBe(false)
    expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBeNull()
  })

  it("si el teléfono no es de otro cliente, actualiza el cliente del pedido como antes", async () => {
    const calls = mockWithPhoneOwner(null)

    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_reasignado).toBe(false)

    const updateCliente = calls.find((c) => c.query.includes("UPDATE clientes"))
    expect(updateCliente).toBeDefined()
    expect(updateCliente?.values).toContain(4)
    expect(calls.find((c) => c.query.includes("UPDATE pedidos"))?.values[0]).toBe(4)
  })
})
