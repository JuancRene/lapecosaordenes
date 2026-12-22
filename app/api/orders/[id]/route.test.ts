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
  fecha_retiro: "2026-12-23T10:00",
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
    expect(transactionMock.mock.calls[0][0].length).toBe(2)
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

  it.each(["", "   ", "0", "000", "00", "0-0", "0000"])(
    "desvincula el pedido y no toca la ficha cuando el teléfono es %j",
    async (telefono_cliente) => {
      const calls = mockWithPhoneOwner(9)

      const response = await PUT(makeRequest({ ...validOrder, telefono_cliente }), { params: Promise.resolve({ id: "21" }) })
      const payload = await response.json()

      expect(response.status).toBe(200)
      expect(payload.cliente_reasignado).toBe(false)
      expect(calls.some((call) => call.query.includes("SELECT id FROM clientes WHERE telefono"))).toBe(false)
      expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
      expect(calls.some((call) => call.query.includes("INSERT INTO clientes"))).toBe(false)
      const updatePedido = calls.find((call) => call.query.includes("UPDATE pedidos"))
      expect(updatePedido?.values[0]).toBeNull()
      expect(updatePedido?.values[3]).toBe("")
      expect(updatePedido?.values).not.toContain(telefono_cliente.trim() || "___")
    },
  )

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
    expect(payload.cliente_cambiado).toBe(false)

    const updateCliente = calls.find((c) => c.query.includes("UPDATE clientes"))
    expect(updateCliente).toBeDefined()
    expect(updateCliente?.values).toContain(4)
    expect(calls.find((c) => c.query.includes("UPDATE pedidos"))?.values[0]).toBe(4)
  })

  function mockCustomerSwitch(options: { selectedExists?: boolean; phoneOwnerId?: number | null } = {}) {
    const calls: Array<{ query: string; values: unknown[] }> = []
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
          const query = strings.join(" ")
          calls.push({ query, values })
          if (query.includes("FROM pedidos")) return Promise.resolve([{ id_cliente: 4, id_empleado: null, vendedor_numero: null }])
          if (query.includes("WHERE telefono")) {
            return Promise.resolve(options.phoneOwnerId == null ? [] : [{ id: options.phoneOwnerId }])
          }
          if (query.includes("SELECT id FROM clientes WHERE id")) {
            return Promise.resolve(options.selectedExists === false ? [] : [{ id: values[0] }])
          }
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })
    return calls
  }

  it("rechaza un id_cliente inválido antes de consultar la base", async () => {
    const response = await PUT(makeRequest({ ...validOrder, id_cliente: "abc" }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("cliente seleccionado")
    expect(neonMock).not.toHaveBeenCalled()
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("rechaza un cliente elegido que no existe y no abre la transacción", async () => {
    mockCustomerSwitch({ selectedExists: false })

    const response = await PUT(makeRequest({ ...validOrder, id_cliente: 99 }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("no existe")
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("al elegir otro cliente re-vincula el pedido y no toca la ficha anterior ni duplica", async () => {
    const calls = mockCustomerSwitch()

    const response = await PUT(
      makeRequest({
        ...validOrder,
        id_cliente: 9,
        nombre_cliente: "Luis",
        apellido_cliente: "Gómez",
        telefono_cliente: "4440000",
      }),
      { params: Promise.resolve({ id: "21" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_cambiado).toBe(true)
    expect(payload.cliente_reasignado).toBe(false)

    const updateCliente = calls.find((call) => call.query.includes("UPDATE clientes"))
    expect(updateCliente?.values.at(-1)).toBe(9)
    expect(updateCliente?.values).not.toContain(4)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBe(9)
    expect(calls.some((call) => call.query.includes("INSERT INTO clientes"))).toBe(false)
  })

  it("si el teléfono del cliente elegido es de un tercero, no reescribe ninguna ficha", async () => {
    const calls = mockCustomerSwitch({ phoneOwnerId: 12 })

    const response = await PUT(makeRequest({ ...validOrder, id_cliente: 9 }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_cambiado).toBe(true)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
    expect(calls.some((call) => call.query.includes("INSERT INTO clientes"))).toBe(false)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBe(9)
  })

  it("si se envía el mismo id_cliente, sigue actualizando a ese cliente", async () => {
    const calls = mockCustomerSwitch()

    const response = await PUT(makeRequest({ ...validOrder, id_cliente: 4 }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_cambiado).toBe(false)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.find((call) => call.query.includes("UPDATE clientes"))?.values).toContain(4)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBe(4)
    expect(calls.some((call) => call.query.includes("SELECT id FROM clientes WHERE id"))).toBe(false)
  })

  it("mantiene el aislamiento del teléfono 0 aunque se envíe el id_cliente actual", async () => {
    const calls = mockCustomerSwitch({ phoneOwnerId: 9 })

    const response = await PUT(
      makeRequest({ ...validOrder, id_cliente: 4, telefono_cliente: "0" }),
      { params: Promise.resolve({ id: "21" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_cambiado).toBe(false)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.some((call) => call.query.includes("WHERE telefono"))).toBe(false)
    expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBeNull()
  })

  it("si no cambia el cliente y el teléfono es de otro, reasigna sin pisar fichas", async () => {
    const calls = mockCustomerSwitch({ phoneOwnerId: 9 })

    const response = await PUT(makeRequest({ ...validOrder, id_cliente: 4 }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_cambiado).toBe(false)
    expect(payload.cliente_reasignado).toBe(true)
    expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBe(9)
  })

  it("no pisa la ficha si el cliente tiene otros pedidos", async () => {
    const calls = mockWithPhoneOwner(null)
    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(200)
    const updateCliente = calls.find((call) => call.query.includes("UPDATE clientes"))
    expect(updateCliente?.query).toContain("otros.id_pedido <>")
    expect(updateCliente?.query).toContain("COALESCE(NULLIF(")
    const updatePedido = calls.find((call) => call.query.includes("UPDATE pedidos"))
    expect(updatePedido?.query).toContain("WHERE id_pedido =")
    expect(updatePedido?.query).toContain("DELETE FROM detalle_pedido")
    expect(updatePedido?.query).toContain("USING updated")
  })

  it("conserva el estado guardado aunque el formulario mande otro", async () => {
    const calls: Array<{ query: string; values: unknown[] }> = []
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
          const query = strings.join(" ")
          calls.push({ query, values })
          if (query.includes("FROM pedidos") && query.includes("xmin")) {
            return Promise.resolve([{ id_cliente: 4, id_empleado: null, vendedor_numero: null, estado: "en cocina", version: "8" }])
          }
          if (query.includes("SELECT id FROM clientes WHERE telefono")) return Promise.resolve([])
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })

    const response = await PUT(
      makeRequest({ ...validOrder, estado: "cancelado", version: "8", metodo_pago: "tarjeta" }),
      { params: Promise.resolve({ id: "21" }) },
    )

    expect(response.status).toBe(200)
    const updatePedido = calls.find((call) => call.query.includes("UPDATE pedidos"))
    expect(updatePedido?.values).toContain("en cocina")
    expect(updatePedido?.values).not.toContain("cancelado")
    expect(updatePedido?.values).not.toContain("tarjeta")
  })

  it("registra la edición en auditoria_pedidos dentro de la misma sentencia", async () => {
    const calls = mockWithPhoneOwner(null)
    const response = await PUT(makeRequest(validOrder), { params: Promise.resolve({ id: "21" }) })

    expect(response.status).toBe(200)
    const updatePedido = calls.find((call) => call.query.includes("UPDATE pedidos"))
    expect(updatePedido?.query).toContain("INSERT INTO auditoria_pedidos")
    expect(updatePedido?.query).toContain("'editado'")
    expect(updatePedido?.query).toContain("eliminado_en IS NULL")
    expect(updatePedido?.query).not.toContain("jsonb_build_object")
    expect(updatePedido?.query).toContain("::jsonb")
    expect(updatePedido?.query).toContain("::boolean")
    expect(updatePedido?.query).toContain("::numeric")
    expect(updatePedido?.query).toContain("NULLIF(")
    const updateCliente = calls.find((call) => call.query.includes("UPDATE clientes"))
    expect(updateCliente?.query).toContain("::text = 'envio'")
    expect(updateCliente?.query).toContain("::text <> ''")
    expect(transactionMock).toHaveBeenCalledOnce()
    expect(transactionMock.mock.calls[0][0].length).toBe(2)
  })

  it("pide recargar si otro ya guardó el pedido", async () => {
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray) => {
          const query = strings.join(" ")
          if (query.includes("FROM pedidos")) {
            return Promise.resolve([{ id_cliente: 4, id_empleado: null, vendedor_numero: null, estado: "pendiente", version: "3" }])
          }
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })

    const response = await PUT(makeRequest({ ...validOrder, version: "9" }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(409)
    expect(payload.error).toContain("Recargá")
    expect(transactionMock).not.toHaveBeenCalled()
  })

  it("rechaza un teléfono nuevo de menos de 6 dígitos que no existe", async () => {
    mockWithPhoneOwner(null)

    const response = await PUT(makeRequest({ ...validOrder, telefono_cliente: "12" }), { params: Promise.resolve({ id: "21" }) })
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("6 dígitos")
    expect(transactionMock).not.toHaveBeenCalled()
  })

  function mockCustomerPhone(options: {
    currentCustomerId?: number
    currentPhone?: string | null
    phoneOwnerId?: number | null
    shared?: boolean
    newCustomerId?: number
  }) {
    const calls: Array<{ query: string; values: unknown[] }> = []
    neonMock.mockImplementation(() => {
      const sql = Object.assign(
        vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
          const query = strings.join(" ")
          calls.push({ query, values })
          if (query.includes("pedidos otros")) {
            return Promise.resolve(options.shared ? [{ shared: 1 }] : [])
          }
          if (query.includes("FROM pedidos")) {
            return Promise.resolve([
              {
                id_cliente: options.currentCustomerId ?? 239,
                id_empleado: null,
                vendedor_numero: null,
                estado: "pendiente",
              },
            ])
          }
          if (query.includes("SELECT telefono FROM clientes")) {
            return Promise.resolve(options.currentPhone === undefined ? [] : [{ telefono: options.currentPhone }])
          }
          if (query.includes("SELECT id FROM clientes WHERE telefono")) {
            return Promise.resolve(options.phoneOwnerId == null ? [] : [{ id: options.phoneOwnerId }])
          }
          if (query.includes("INSERT INTO clientes")) {
            return Promise.resolve([{ id: options.newCustomerId ?? 880 }])
          }
          return Promise.resolve([])
        }),
        { transaction: transactionMock },
      )
      return sql
    })
    return calls
  }

  it("desde una ficha compartida, un teléfono real nuevo crea otra ficha y no toca la anterior", async () => {
    const calls = mockCustomerPhone({
      currentCustomerId: 239,
      currentPhone: "0",
      phoneOwnerId: null,
      shared: true,
      newCustomerId: 880,
    })

    const response = await PUT(
      makeRequest({
        ...validOrder,
        id_cliente: 239,
        nombre_cliente: "Rosa",
        apellido_cliente: "López",
        telefono_cliente: "3415550199",
        calle: "San Martín",
        numero_calle: "120",
      }),
      { params: Promise.resolve({ id: "21" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.success).toBe(true)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.some((call) => call.query.includes("UPDATE clientes"))).toBe(false)
    const insertCliente = calls.find((call) => call.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values).toEqual(expect.arrayContaining(["Rosa", "López", "3415550199", "San Martín", "120"]))
    expect(insertCliente?.values).not.toContain(239)
    const updatePedido = calls.find((call) => call.query.includes("UPDATE pedidos"))
    expect(updatePedido?.values[0]).toBe(880)
    expect(updatePedido?.values).toContain("3415550199")
    expect(updatePedido?.values).not.toContain(239)
    expect(calls.some((call) => call.query.includes("pedidos otros"))).toBe(true)
    expect(transactionMock).toHaveBeenCalledOnce()
    expect(transactionMock.mock.calls[0][0]).toHaveLength(1)
  })

  it("si la ficha no es compartida, un teléfono real nuevo actualiza esa única ficha", async () => {
    const calls = mockCustomerPhone({
      currentCustomerId: 4,
      currentPhone: "1111111",
      phoneOwnerId: null,
      shared: false,
    })

    const response = await PUT(
      makeRequest({ ...validOrder, id_cliente: 4, telefono_cliente: "3415550199" }),
      { params: Promise.resolve({ id: "21" }) },
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.cliente_reasignado).toBe(false)
    expect(calls.some((call) => call.query.includes("INSERT INTO clientes"))).toBe(false)
    const updateCliente = calls.find((call) => call.query.includes("UPDATE clientes"))
    expect(updateCliente?.values).toContain(4)
    expect(updateCliente?.values).toContain("3415550199")
    expect(updateCliente?.query).toContain("otros.id_pedido <>")
    expect(calls.find((call) => call.query.includes("UPDATE pedidos"))?.values[0]).toBe(4)
    expect(transactionMock.mock.calls[0][0]).toHaveLength(2)
  })
})
