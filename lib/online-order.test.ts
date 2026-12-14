import assert from "node:assert/strict"
import test from "node:test"
import { accessFor } from "./access-policy.ts"
import { closedShiftMessage, defaultOnlineHours, parseOnlineHours, shiftStamp } from "./online-hours.ts"
import {
  customerStatus,
  isHoneypotTripped,
  phoneLookupKeys,
  publicImage,
  quoteOrder,
  readPublicOrder,
  sameOriginRequest,
  submittedTooFast,
  type CatalogProduct,
} from "./online-order.ts"
import { iniciarPago, pagoDesdeEleccion } from "./payments.ts"

const catalog = new Map<number, CatalogProduct>([
  [
    7,
    {
      id: 7,
      nombre: "Pizza",
      descripcion: null,
      imagen: null,
      precio: 8000,
      tipoPrecio: "unidad",
      categoria: "Pizzas",
    },
  ],
  [
    8,
    {
      id: 8,
      nombre: "Vacío",
      descripcion: null,
      imagen: null,
      precio: 15000,
      tipoPrecio: "peso",
      categoria: "Carnes",
    },
  ],
])

test("el precio lo pone el catálogo, no el cliente", () => {
  const quoted = quoteOrder([{ id: 7, cantidad: 2 }], catalog, "retiro", 2000)
  assert.equal(quoted.ok, true)
  if (!quoted.ok) return
  assert.equal(quoted.lines[0]?.precio, 8000)
  assert.equal(quoted.lines[0]?.subtotal, 16000)
  assert.equal(quoted.costoEnvio, 0)
  assert.equal(quoted.total, 16000)
})

test("el envío suma el costo del local y el kilo usa el precio de la base", () => {
  const quoted = quoteOrder([{ id: 8, cantidad: 0.5 }], catalog, "envio", 2500)
  assert.equal(quoted.ok, true)
  if (!quoted.ok) return
  assert.equal(quoted.lines[0]?.subtotal, 7500)
  assert.equal(quoted.lines[0]?.pesoReal, 0.5)
  assert.equal(quoted.total, 10000)
})

test("un producto que no está online no se puede colar", () => {
  const quoted = quoteOrder([{ id: 99, cantidad: 1 }], catalog, "retiro", 0)
  assert.equal(quoted.ok, false)
})

test("el pedido público no lee el precio que manda el navegador", () => {
  const parsed = readPublicOrder({
    nombre: "Ana Pérez",
    telefono: "11 5555-4444",
    tipo: "retiro",
    fecha: "2026-12-24",
    turno: "tarde",
    pago: "efectivo",
    items: [{ id: 7, cantidad: 1, precio: 1 }],
  })
  assert.equal(parsed.ok, true)
  if (!parsed.ok) return
  assert.equal(parsed.order.telefono, "1155554444")
  assert.equal("precio" in parsed.order.items[0]!, false)
  const quoted = quoteOrder(parsed.order.items, catalog, "retiro", 2000)
  assert.equal(quoted.ok, true)
  if (!quoted.ok) return
  assert.equal(quoted.total, 8000)
})

test("un pedido armado en otro sitio no pasa", () => {
  const ajeno = new Request("https://lapecosa.example/api/public/orders", {
    headers: { origin: "https://otro.example", host: "lapecosa.example" },
  })
  const propio = new Request("https://lapecosa.example/api/public/orders", {
    headers: { origin: "https://lapecosa.example", host: "lapecosa.example" },
  })
  assert.equal(sameOriginRequest(ajeno), false)
  assert.equal(sameOriginRequest(propio), true)
  assert.equal(sameOriginRequest(new Request("https://lapecosa.example/api/public/orders")), true)
})

test("el honeypot y un envío instantáneo se rechazan", () => {
  assert.equal(isHoneypotTripped({ empresa: "spam" }), true)
  assert.equal(isHoneypotTripped({ empresa: "" }), false)
  assert.equal(submittedTooFast(1_000, 1_500), true)
  assert.equal(submittedTooFast(0, 3_000), false)
})

test("el teléfono matchea con y sin 54 y con el 9 del celular", () => {
  const keys = phoneLookupKeys("541155554444")
  assert.ok(keys.includes("541155554444"))
  assert.ok(keys.includes("1155554444"))
  assert.ok(keys.includes("5491155554444"))
})

test("una foto placeholder o una url rara no se publica", () => {
  assert.equal(publicImage("/placeholder.svg?height=200"), null)
  assert.equal(publicImage("javascript:alert(1)"), null)
  assert.equal(publicImage("https://cdn.ejemplo.com/pizza.jpg"), "https://cdn.ejemplo.com/pizza.jpg")
})

test("el turno cerrado y la fecha pasada no dejan pedir", () => {
  const hours = defaultOnlineHours(2026)
  hours[1]!.turnos[1]!.activo = false
  assert.equal(closedShiftMessage(hours, "2026-12-24", "tarde", "2026-12-13"), "Ese turno está cerrado para pedidos online.")
  assert.equal(closedShiftMessage(hours, "2026-12-23", "mañana", "2026-12-25"), "Esa fecha ya pasó.")
  assert.equal(shiftStamp("2026-12-24", "mañana"), "2026-12-24T10:00:00")
  assert.equal(shiftStamp("2026-12-24", "tarde"), "2026-12-24T18:00:00")
})

test("los horarios inválidos no se guardan y un json vacío usa el default", () => {
  assert.equal(parseOnlineHours("{").ok, false)
  const parsed = parseOnlineHours("", 2026)
  assert.equal(parsed.ok, true)
  if (!parsed.ok) return
  assert.equal(parsed.hours.length, 4)
  assert.equal(parsed.hours[0]?.fecha, "2026-12-23")
})

test("mercado pago queda preparado pero no cobra", async () => {
  const pago = pagoDesdeEleccion("mercadopago")
  assert.ok(pago)
  if (!pago) return
  const inicio = await iniciarPago(pago)
  assert.equal(inicio.listo, false)
  const efectivo = pagoDesdeEleccion("efectivo")
  assert.ok(efectivo)
  if (!efectivo) return
  assert.equal((await iniciarPago(efectivo)).listo, true)
})

test("el estado inicial le dice al cliente que falta la confirmación del local", () => {
  assert.equal(customerStatus("pendiente_confirmar").titulo, "Pendiente de confirmación")
  assert.equal(customerStatus("cancelado").tono, "mal")
  assert.equal(customerStatus("pendiente").titulo, "Confirmado")
})

test("solo tres rutas públicas quedan abiertas y el resto sigue con sesión", () => {
  assert.equal(accessFor("/api/public/menu", "GET"), "public")
  assert.equal(accessFor("/api/public/menu", "POST"), "staff")
  assert.equal(accessFor("/api/public/orders", "POST"), "public")
  assert.equal(accessFor("/api/public/orders", "GET"), "staff")
  assert.equal(accessFor(`/api/public/orders/${"a".repeat(64)}`, "GET"), "public")
  assert.equal(accessFor(`/api/public/orders/${"a".repeat(64)}`, "DELETE"), "staff")
  assert.equal(accessFor("/api/public/orders/corto", "GET"), "staff")
  assert.equal(accessFor("/api/orders", "GET"), "staff")
  assert.equal(accessFor("/api/orders", "POST"), "staff")
  assert.equal(accessFor("/api/order-chat", "POST"), "staff")
  assert.equal(accessFor("/api/order-chat/transcribe", "POST"), "staff")
  assert.equal(accessFor("/api/admin/settings", "PUT"), "admin")
  assert.equal(accessFor("/api/customers", "GET"), "admin")
})
