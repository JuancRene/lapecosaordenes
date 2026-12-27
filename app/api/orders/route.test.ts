import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock, state } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  state: { occupiedIds: [] as number[], idHeldByOtherOrder: false, overflow: false },
}))

vi.mock("@neondatabase/serverless", () => ({ neon: () => sqlMock }))
vi.mock("@/lib/database", () => ({ getPedidosWithDetails: vi.fn() }))

import { POST } from "./route"

type Call = { query: string; values: unknown[] }

function calls(): Call[] {
  return sqlMock.mock.calls.map((call) => {
    const [strings, ...values] = call as unknown as [TemplateStringsArray, ...unknown[]]
    return { query: strings.join("?"), values }
  })
}

const cart = [
  {
    produto: { id_produto: 7, tipo_precio: "unidad", precio_unitario: "100" },
    cantidad: 2,
    unidad_venta: "unidad",
  },
]

const baseCustomer = {
  nombre: "Ana",
  apellido: "Pérez",
  telefono: "5551234",
  metodoPago: "efectivo",
}

const deliveryOrder = {
  customer: {
    ...baseCustomer,
    tipoEntrega: "envio",
    calle: "Paraguay",
    numero_calle: "384",
    fechaEnvio: "2026-12-23T10:00",
  },
  cart,
  employeeId: 0,
  vendedorNumero: "12",
  costo_envio: 2000,
}

const pickupOrder = (fechaRetiro: string) => ({
  customer: { ...baseCustomer, tipoEntrega: "retiro", fechaRetiro },
  cart,
  employeeId: 0,
  vendedorNumero: "12",
  costo_envio: 0,
})

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/orders — asignación de ID de pedido", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test.invalid/db"
    state.occupiedIds = []
    state.idHeldByOtherOrder = false
    state.overflow = false
    sqlMock.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join("?")
      if (query.includes("SELECT id FROM clientes WHERE telefono")) return Promise.resolve([])
      if (query.includes("INSERT INTO pedidos")) {
        if (state.overflow) return Promise.resolve([{ id_pedido: 901, overflow: true }])
        if (state.idHeldByOtherOrder) return Promise.resolve([{ id_pedido: null }])
        return Promise.resolve([{ id_pedido: 1, overflow: false }])
      }
      return Promise.resolve([])
    })
    Object.assign(sqlMock, {
      transaction: vi.fn(async (queries: Array<Promise<unknown>>) => {
      const results = []
      for (const query of queries) results.push(await query)
      return results
    }),
    })
  })

  it("un envío del 23/12 a la mañana usa el rango 1-50, igual que un retiro", async () => {
    const response = await POST(makeRequest(deliveryOrder))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(1)
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([1, 50]))
    expect(allocation?.query).toContain("NOT EXISTS")
    expect(allocation?.query).not.toContain("DELETE FROM pedidos")
    expect(allocation?.query).not.toContain("eliminado_en IS NULL")
    expect(allocation?.values).toEqual(expect.arrayContaining([901]))
    expect(allocation?.query).toContain("auditoria_pedidos")
    expect(calls().some((c) => c.query.includes("pg_advisory_xact_lock"))).toBe(true)
  })

  it("un envío no borra un pedido que ya ocupa un número", async () => {
    state.idHeldByOtherOrder = true

    const response = await POST(makeRequest(pickupOrder("2026-12-23T08:30")))
    const payload = await response.json()

    expect(response.status).toBe(409)
    expect(payload.error).toContain("No hay números libres")
    expect(calls().some((c) => c.query.includes("DELETE FROM pedidos"))).toBe(false)
    expect(calls().some((c) => c.query.includes("NOT EXISTS"))).toBe(true)
  })

  it("si el rango principal está lleno asigna el primer extra desde 901", async () => {
    state.overflow = true

    const response = await POST(makeRequest(pickupOrder("2026-12-24T09:00")))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(901)
    expect(payload.overflow).toBe(true)
    expect(payload.message).toContain("número extra #901")
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([101, 250, 901]))
    expect(allocation?.query).not.toContain("DELETE FROM")
    expect(allocation?.query).not.toContain("eliminado_en IS NULL")
    expect(allocation?.query).toContain("'creado'")
  })

  it("al asignar el número mira todos los pedidos, de retiro o de envío", async () => {
    await POST(makeRequest(pickupOrder("2026-12-23T08:30")))

    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.query).toContain("FROM pedidos")
    expect(allocation?.query).not.toContain("DELETE FROM")
  })

  it("un envío del 23/12 a la tarde usa el rango 51-100", async () => {
    const response = await POST(
      makeRequest({ ...deliveryOrder, customer: { ...deliveryOrder.customer, fechaEnvio: "2026-12-23T16:00" } }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([51, 100]))
  })

  it("un retiro del 24/12 a la mañana sigue usando el rango 101-250", async () => {
    const response = await POST(makeRequest(pickupOrder("2026-12-24T09:00")))
    const payload = await response.json()

    expect(response.status).toBe(200)
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([101, 250]))
  })

  it("un retiro del 30/12 a la mañana usa el rango 501-550", async () => {
    const response = await POST(makeRequest(pickupOrder("2026-12-30T09:00")))
    const payload = await response.json()

    expect(response.status).toBe(200)
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([501, 550, 901]))
  })

  it("un envío del 31/12 a la tarde usa el rango 751-900", async () => {
    const response = await POST(
      makeRequest({ ...deliveryOrder, customer: { ...deliveryOrder.customer, fechaEnvio: "2026-12-31T18:00" } }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    const allocation = calls().find((c) => c.query.includes("generate_series"))
    expect(allocation?.values).toEqual(expect.arrayContaining([751, 900, 901]))
  })
  it("permite crear un pedido sin nombre: guarda vacío y no pisa el nombre de un cliente existente", async () => {
    const { nombre: _omitido, ...sinNombre } = pickupOrder("2026-12-23T08:30").customer
    const response = await POST(makeRequest({ ...pickupOrder("2026-12-23T08:30"), customer: sinNombre }))

    expect(response.status).toBe(200)
    const insertCliente = calls().find((c) => c.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values).toContain("")
    expect(insertCliente?.query).toContain("COALESCE(NULLIF(EXCLUDED.nombre, ''), clientes.nombre)")
    expect(insertCliente?.query).toContain("COALESCE(NULLIF(EXCLUDED.apellido, ''), clientes.apellido)")
    expect(insertCliente?.query).toContain("COALESCE(NULLIF(EXCLUDED.direccion, ''), clientes.direccion)")
    const insertPedido = calls().find((c) => c.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.values).toContain("")
  })

  it("crea un cliente solo con apellido: guarda nombre vacío y conserva el apellido", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    const response = await POST(
      makeRequest({ ...order, customer: { ...order.customer, nombre: "   ", apellido: "Klug" } }),
    )

    expect(response.status).toBe(200)
    const insertCliente = calls().find((c) => c.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values).toContain("")
    expect(insertCliente?.values).toContain("Klug")
    expect(insertCliente?.values).not.toContain("Sin nombre")
    const insertPedido = calls().find((c) => c.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.values).toContain("")
    expect(insertPedido?.values).toContain("Klug")
    expect(insertPedido?.values).not.toContain("Sin nombre")
  })

  it("no comparte el registro de cliente cuando el teléfono es el placeholder 0", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    const response = await POST(
      makeRequest({ ...order, customer: { ...order.customer, telefono: "0", nombre: "Clotilde", apellido: "Fernández" } }),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    const insertPedido = calls().find((call) => call.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.query).toContain("WHERE")
    expect(insertPedido?.query).toContain("(SELECT id FROM upsert)")
    expect(insertPedido?.values).toContain(false)
    expect(insertPedido?.values).toContain("Clotilde")
    expect(insertPedido?.values).toContain("Fernández")
    const linkFlag = insertPedido?.values.indexOf(false) ?? -1
    expect(insertPedido?.values[linkFlag - 6]).toBe("")
    expect(insertPedido?.values).not.toContain("0")
  })

  it.each([
    ["vacío", ""],
    ["null", null],
    ["ausente", undefined],
    ["000", "000"],
    ["00", "00"],
    ["0-0", "0-0"],
  ])("guarda sin ficha cuando el teléfono es %s", async (_label, telefono) => {
    const order = pickupOrder("2026-12-23T08:30")
    const customer = { ...order.customer, nombre: "Clotilde", apellido: "Fernández" }
    if (telefono !== undefined) customer.telefono = telefono as string
    else delete (customer as { telefono?: string }).telefono

    const response = await POST(makeRequest({ ...order, customer }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.orderId).toBe(1)
    expect(calls().some((call) => call.query.includes("SELECT id FROM clientes"))).toBe(false)
    const insertPedido = calls().find((call) => call.query.includes("INSERT INTO pedidos"))
    expect(insertPedido?.query).toContain("INSERT INTO clientes")
    expect(insertPedido?.query).toContain("WHERE")
    expect(insertPedido?.query).toContain("(SELECT id FROM upsert)")
    const linkFlag = insertPedido?.values.indexOf(false) ?? -1
    expect(linkFlag).toBeGreaterThan(5)
    expect(insertPedido?.values[linkFlag]).toBe(false)
    expect(insertPedido?.values[linkFlag - 6]).toBe("")
    expect(insertPedido?.values).not.toContain("000")
    expect(insertPedido?.values).not.toContain("0-0")
    expect((sqlMock as unknown as { transaction: ReturnType<typeof vi.fn> }).transaction).toHaveBeenCalled()
  })

  it("recorta los espacios del nombre", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    await POST(makeRequest({ ...order, customer: { ...order.customer, nombre: "  Ana  " } }))

    const insertCliente = calls().find((c) => c.query.includes("INSERT INTO clientes"))
    expect(insertCliente?.values).toContain("Ana")
  })

  it("no manda parámetros sin cast a jsonb_build_object al crear el pedido", async () => {
    const response = await POST(makeRequest(deliveryOrder))
    expect(response.status).toBe(200)

    const allocation = calls().find((call) => call.query.includes("auditoria_pedidos"))
    expect(allocation?.query).not.toContain("jsonb_build_object")
    expect(allocation?.query).not.toMatch(/NULLIF\(\?(?!::text)/)
    expect(allocation?.query).toContain("?::jsonb")
    expect(allocation?.query).toContain("THEN ?::text")
    expect(allocation?.query).toContain("ELSE ?::text")
    expect(allocation?.query).toContain("NULLIF(?::text, '')")
    expect(allocation?.query).toContain("?::boolean")

    const snapshot = allocation?.values.find((value) => typeof value === "string" && value.includes('"estado"'))
    expect(JSON.parse(String(snapshot))).toEqual({
      total: 2200,
      nombre_cliente: "Ana",
      apellido_cliente: "Pérez",
      tipo_pedido: "envio",
      estado: "pendiente",
    })
    expect(allocation?.values).toEqual(
      expect.arrayContaining([
        "Pedido nuevo, total $2.200",
        "Pedido nuevo, total $2.200. Turno completo: número extra",
      ]),
    )
  })

  it("serializa el apellido vacío como null en la auditoría, igual que NULLIF", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    const response = await POST(makeRequest({ ...order, customer: { ...order.customer, apellido: "   " } }))
    expect(response.status).toBe(200)

    const allocation = calls().find((call) => call.query.includes("auditoria_pedidos"))
    const snapshot = allocation?.values.find((value) => typeof value === "string" && value.includes('"estado"'))
    expect(JSON.parse(String(snapshot)).apellido_cliente).toBeNull()
    expect(JSON.parse(String(snapshot)).nombre_cliente).toBe("Ana")
  })

  it("rechaza un teléfono nuevo demasiado corto", async () => {
    const order = pickupOrder("2026-12-23T08:30")
    const response = await POST(makeRequest({ ...order, customer: { ...order.customer, telefono: "12" } }))
    const payload = await response.json()

    expect(response.status).toBe(400)
    expect(payload.error).toContain("6 dígitos")
    expect((sqlMock as unknown as { transaction: ReturnType<typeof vi.fn> }).transaction).not.toHaveBeenCalled()
  })
})
