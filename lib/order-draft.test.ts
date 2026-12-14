// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { buildOrderDraft, draftToOrderBody, parseShift, resolvePickup, shopYear, vendorNumberOk, type CatalogProduct } from "./order-draft.ts"

const catalog: CatalogProduct[] = [
  { id: 12, nombre: "Pollo al horno", precio: 8900, tipoPrecio: "unidad" },
  { id: 21, nombre: "Vacío", precio: 14500, tipoPrecio: "kilo" },
  { id: 41, nombre: "Papas fritas", precio: 3500, tipoPrecio: "porcion" },
]

const cliente = {
  id: 4,
  nombre: "Juan",
  apellido: "Pérez",
  telefono: "3511234567",
  nuevo: false,
  elegidoPor: "telefono" as const,
}

test("mediodía, manana y temprano son la mañana; noche y tardecita son la tarde", () => {
  for (const value of ["mediodía", "al mediodia", "a la mañana", "manana", "temprano"]) {
    assert.equal(parseShift(value), "mañana")
  }
  for (const value of ["a la tarde", "tardecita", "noche"]) {
    assert.equal(parseShift(value), "tarde")
  }
})

test("el 31 a la mañana está habilitado y el año es el de Buenos Aires", () => {
  const morning = resolvePickup({ dia: 31, turno: "manana" }, 2026)
  assert.equal(morning.ok, true)
  assert.equal(morning.fecha, "2026-12-31T08:30")
  assert.equal(morning.turno, "mañana")
  assert.match(morning.mensaje, /habilitado/)
  assert.equal(morning.mensaje.includes("no está disponible"), false)
  const noon = resolvePickup({ dia: 31, turno: "al mediodia" }, 2026)
  assert.equal(noon.ok, true)
  assert.equal(noon.turno, "mañana")
  const ask = resolvePickup({ dia: 31 }, 2026)
  assert.equal(ask.ok, false)
  assert.deepEqual(ask.disponibles, ["mañana", "tarde"])
  assert.match(ask.mensaje, /mañana/)
  assert.match(ask.mensaje, /tarde/)
  assert.equal(shopYear(new Date("2027-01-01T02:00:00Z")), 2026)
})

test("el 24 a la tarde cae en el turno de la tarde", () => {
  const pickup = resolvePickup({ dia: 24, turno: "tarde" }, 2026)
  assert.equal(pickup.ok, true)
  assert.equal(pickup.fecha, "2026-12-24T17:30")
})

test("un día que no es de retiro no arma el borrador", () => {
  const draft = buildOrderDraft(
    {
      customer: cliente,
      items: [{ productId: 12, cantidad: 2, unidad: "unidad" }],
      tipoEntrega: "retiro",
      fecha: "2026-12-25T11:00",
    },
    catalog,
  )
  assert.equal(draft.listo, false)
  assert.match(draft.preguntas.join(" "), /23, 24, 30 y 31/)
})

test("el precio sale de la carta y el total cierra", () => {
  const draft = buildOrderDraft(
    {
      customer: cliente,
      items: [
        { productId: 12, cantidad: 2, unidad: "unidad" },
        { productId: 41, cantidad: 1, unidad: "porcion" },
      ],
      tipoEntrega: "retiro",
      fecha: "2026-12-24T17:30",
    },
    catalog,
  )
  assert.equal(draft.listo, true)
  assert.equal(draft.total, 8900 * 2 + 3500)
  assert.equal(draft.turno, "tarde")
  const body = draftToOrderBody(draft, { employeeId: 2, vendedorNumero: "7" })
  assert.equal(body.vendedorNumero, "7")
  assert.equal(body.cart[0].produto.precio_unitario, 8900)
  assert.equal(body.customer.fechaRetiro, "2026-12-24T17:30")
})

test("un corte por kilo sin unidad pregunta antes de guardar", () => {
  const draft = buildOrderDraft(
    {
      customer: cliente,
      items: [{ productId: 21, cantidad: 1 }],
      tipoEntrega: "retiro",
      fecha: "2026-12-24T17:30",
    },
    catalog,
  )
  assert.equal(draft.listo, false)
  assert.match(draft.preguntas.join(" "), /kilo/)
})

test("dos napolitanas de un kilo que también se vende por unidad quedan por unidad", () => {
  const draft = buildOrderDraft(
    {
      customer: cliente,
      items: [{ productId: 34, cantidad: 2 }],
      tipoEntrega: "retiro",
      fecha: "2026-12-31T17:30",
    },
    [{ id: 34, nombre: "Napolitana de Pollo", precio: 24000, tipoPrecio: "kilo", permiteUnidad: true }],
  )
  assert.equal(draft.items[0].unidad, "unidad")
  assert.equal(draft.items[0].subtotal, 0)
  assert.match(draft.items[0].nota || "", /unidad/)
  assert.equal(draft.listo, true)
})

test("el número de vendedor es el mismo que pide el mostrador", () => {
  assert.equal(vendorNumberOk("7"), true)
  assert.equal(vendorNumberOk("12"), true)
  assert.equal(vendorNumberOk(""), false)
  assert.equal(vendorNumberOk("123"), false)
})
