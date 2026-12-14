import { getPickupShift, validatePickupTime } from "../components/order/pickup-dates"

export type CatalogProduct = {
  id: number
  nombre: string
  precio: number
  tipoPrecio: string
  categoria?: string
  permiteUnidad?: boolean
}

export type DraftCustomer = {
  id: number | null
  nombre: string
  apellido: string
  telefono: string
  nuevo: boolean
  elegidoPor: "telefono" | "nombre" | "nuevo" | "manual"
}

export type DraftItem = {
  productId: number
  nombre: string
  cantidad: number
  unidad: string
  precioUnitario: number
  subtotal: number
  tipoPrecio: string
  nota?: string
}

export type OrderDraft = {
  customer: DraftCustomer
  items: DraftItem[]
  tipoEntrega: "retiro" | "envio"
  fecha: string
  turno: "mañana" | "tarde" | null
  calle: string
  numero: string
  piso: string
  departamento: string
  tomadoPorTelefono: boolean
  total: number
  listo: boolean
  preguntas: string[]
}

export type DraftRequest = {
  customer: DraftCustomer
  items: { productId: number; cantidad: number; unidad?: string }[]
  tipoEntrega: "retiro" | "envio"
  fecha?: string
  calle?: string
  numero?: string
  piso?: string
  departamento?: string
  tomadoPorTelefono?: boolean
}

const MORNING = "08:30"
const AFTERNOON = "17:30"

const PICKUP_DAYS = [23, 24, 30, 31]
const TURNOS_ABIERTOS = ["mañana", "tarde"] as const

export function shopYear(now = new Date()): number {
  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
  }).format(now)
  return Number(year)
}

export function parseShift(value?: string): "mañana" | "tarde" | null {
  if (!value) return null
  const text = value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
  if (/\b(mediodia|medio dia|temprano|manana)\b/.test(text)) return "mañana"
  if (/\b(tardecita|tarde|noche)\b/.test(text)) return "tarde"
  return null
}

export function resolvePickup(
  input: { dia?: number; turno?: string; fecha?: string },
  year = shopYear(),
): { ok: boolean; fecha?: string; turno?: "mañana" | "tarde"; disponibles: string[]; mensaje: string } {
  const turno = parseShift(input.turno)
  const oferta = "El 23, 24, 30 y 31 de diciembre se retiran a la mañana (8:30 a 13:30) o a la tarde (17:30 a 21:00). Esos turnos están habilitados."
  if (input.fecha) {
    const raw = input.fecha.length >= 16 && input.fecha.includes("T") ? input.fecha.slice(0, 16) : input.fecha
    const check = validatePickupTime(raw)
    if (!check.valid) return { ok: false, disponibles: [...TURNOS_ABIERTOS], mensaje: check.message || oferta }
    return { ok: true, fecha: raw, turno: getPickupShift(raw) || undefined, disponibles: [...TURNOS_ABIERTOS], mensaje: "Esa fecha y ese horario están habilitados." }
  }
  if (!input.dia || !PICKUP_DAYS.includes(input.dia)) {
    return { ok: false, disponibles: [...TURNOS_ABIERTOS], mensaje: oferta }
  }
  if (!turno) {
    return {
      ok: false,
      disponibles: [...TURNOS_ABIERTOS],
      mensaje: `El ${input.dia}/12 se puede retirar a la mañana (8:30 a 13:30) o a la tarde (17:30 a 21:00). Las dos están habilitadas.`,
    }
  }
  const fecha = `${year}-12-${String(input.dia).padStart(2, "0")}T${turno === "tarde" ? AFTERNOON : MORNING}`
  const check = validatePickupTime(fecha)
  if (!check.valid) return { ok: false, disponibles: [...TURNOS_ABIERTOS], mensaje: check.message || oferta }
  const horario = turno === "tarde" ? "17:30 a 21:00" : "8:30 a 13:30"
  return {
    ok: true,
    fecha,
    turno,
    disponibles: [...TURNOS_ABIERTOS],
    mensaje: `El ${input.dia}/12 a la ${turno} está habilitado (${horario}).`,
  }
}

function needsWeight(tipo: string): boolean {
  return tipo === "kilo" || tipo === "peso"
}

export function buildOrderDraft(request: DraftRequest, catalog: CatalogProduct[]): OrderDraft {
  const preguntas: string[] = []
  const customer = request.customer
  if (!customer.nombre.trim() || !customer.apellido.trim()) preguntas.push("Me falta el nombre y el apellido.")
  if (customer.telefono.replace(/\D/g, "").length < 8) preguntas.push("Me falta un teléfono válido.")

  const items: DraftItem[] = []
  if (!request.items.length) preguntas.push("Decime qué productos y cuántos.")
  for (const line of request.items) {
    const product = catalog.find((item) => item.id === line.productId)
    if (!product) {
      preguntas.push("Hay un producto que no está en la carta.")
      continue
    }
    const cantidad = Number(line.cantidad)
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      preguntas.push(`¿Cuánto de ${product.nombre}?`)
      continue
    }
    const unidadPedida = (line.unidad || "").toLowerCase()
    let unidad = "unidad"
    let nota = ""
    if (needsWeight(product.tipoPrecio)) {
      if (unidadPedida === "kg" || unidadPedida === "kilo") unidad = "kg"
      else if (unidadPedida === "unidad" || unidadPedida === "u" || product.permiteUnidad) {
        unidad = "unidad"
        nota = "Lo anoté por unidad, no por kilo. El precio se define al pesar."
      } else {
        preguntas.push(`${product.nombre} se vende por kilo. ¿Cuántos kilos?`)
        unidad = "kg"
        nota = "Falta confirmar si va por kilo."
      }
    } else if (product.tipoPrecio === "porcion") unidad = "porcion"
    const subtotal = unidad === "unidad" && needsWeight(product.tipoPrecio) ? 0 : Math.round(cantidad * product.precio)
    items.push({
      productId: product.id,
      nombre: product.nombre,
      cantidad,
      unidad,
      precioUnitario: product.precio,
      subtotal,
      tipoPrecio: product.tipoPrecio,
      nota: nota || undefined,
    })
  }

  const tipoEntrega = request.tipoEntrega === "envio" ? "envio" : "retiro"
  let fecha = ""
  let turno: OrderDraft["turno"] = null
  if (!request.fecha) {
    preguntas.push("¿Qué día y qué turno? Mañana es 8:30 a 13:30, tarde es 17:30 a 21:00.")
  } else {
    const pickup = resolvePickup({ fecha: request.fecha })
    if (!pickup.ok || !pickup.fecha) preguntas.push(pickup.mensaje)
    else {
      fecha = pickup.fecha
      turno = getPickupShift(fecha)
    }
  }

  if (tipoEntrega === "envio") {
    if (!(request.calle || "").trim()) preguntas.push("Para el envío me falta la calle.")
    if (!(request.numero || "").trim()) preguntas.push("Para el envío me falta el número.")
  }

  const unicas = [...new Set(preguntas)]
  const total = items.reduce((sum, item) => sum + item.subtotal, 0)
  return {
    customer,
    items,
    tipoEntrega,
    fecha,
    turno,
    calle: request.calle || "",
    numero: request.numero || "",
    piso: request.piso || "",
    departamento: request.departamento || "",
    tomadoPorTelefono: request.tomadoPorTelefono !== false,
    total,
    listo: unicas.length === 0 && items.length > 0,
    preguntas: unicas,
  }
}

export function draftToOrderBody(draft: OrderDraft, input: { employeeId: number; vendedorNumero: string }) {
  return {
    customer: {
      nombre: draft.customer.nombre,
      apellido: draft.customer.apellido,
      telefono: draft.customer.telefono,
      direccion: draft.numero,
      calle: draft.calle,
      numero_calle: draft.numero,
      piso: draft.piso,
      departamento: draft.departamento,
      tipoEntrega: draft.tipoEntrega,
      fechaRetiro: draft.tipoEntrega === "retiro" ? draft.fecha : null,
      fechaEnvio: draft.tipoEntrega === "envio" ? draft.fecha : null,
      metodoPago: "efectivo",
      tomadoPorTelefono: draft.tomadoPorTelefono,
    },
    cart: draft.items.map((item) => ({
      produto: {
        id_produto: item.productId,
        nome: item.nombre,
        precio_unitario: item.precioUnitario,
        tipo_precio: item.tipoPrecio,
        activo: true,
        fecha_creacion: "",
      },
      cantidad: item.cantidad,
      peso: item.unidad === "kg" ? item.cantidad : undefined,
      unidad_venta: item.unidad === "kg" ? "kg" : "unidad",
      observaciones: "",
    })),
    employeeId: input.employeeId,
    vendedorNumero: input.vendedorNumero,
    observaciones: "",
    costo_envio: 0,
  }
}

export function vendorNumberOk(value: string): boolean {
  return /^\d{1,2}$/.test(value.trim())
}
