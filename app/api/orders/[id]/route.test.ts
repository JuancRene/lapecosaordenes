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
          if (query.includes("SELECT id_cliente FROM pedidos")) return Promise.resolve([{ id_cliente: 4 }])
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

  it("bloquea el cambio de teléfono si pertenece a otro cliente", async () => {
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray) => {
          const query = strings.join(" ")
          if (query.includes("SELECT id_cliente FROM pedidos")) return Promise.resolve([{ id_cliente: 4 }])
          if (query.includes("SELECT id FROM clientes WHERE telefono")) return Promise.resolve([{ id: 9 }])
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })

    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(409)
    expect(payload.error).toContain("Ese teléfono ya pertenece")
    expect(transactionMock).not.toHaveBeenCalled()
  })
})
