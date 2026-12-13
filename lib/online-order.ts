import { closedShiftMessage, type OnlineDay, type ShiftId, shiftStamp } from "./online-hours"
import { parsePositiveInt } from "./numbers"

export const ONLINE_STATUS = "pendiente_confirmar"
export const HONEYPOT_FIELD = "empresa"
export const MIN_FORM_MS = 800
export const MAX_ITEMS = 25
export const MAX_NOTES = 400

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]{1,59}$/u

export type CatalogProduct = {
  id: number
  nombre: string
  descripcion: string | null
  imagen: string | null
  precio: number
  tipoPrecio: string
  categoria: string
}

export type OrderLine = {
  productId: number
  nombre: string
  cantidad: number
  precio: number
  subtotal: number
  unidadVenta: string
  pesoReal: number | null
  vendidoPorUnidad: boolean
}

export type PublicOrderInput = {
  nombre: string
  apellido: string | null
  telefono: string
  tipo: "retiro" | "envio"
  calle: string
  numero: string
  piso: string | null
  departamento: string | null
  fecha: string
  turno: ShiftId
  notas: string
  pago: unknown
  items: { id: number; cantidad: number }[]
}

export function isHoneypotTripped(body: Record<string, unknown>): boolean {
  const bait = body[HONEYPOT_FIELD]
  return typeof bait === "string" ? bait.trim().length > 0 : bait != null && bait !== ""
}

export function submittedTooFast(startedAt: unknown, now = Date.now()): boolean {
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt)) return false
  return now - startedAt < MIN_FORM_MS
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "")
}

/** Variantes razonables de un celular argentino para encontrar el cliente ya cargado. */
export function phoneLookupKeys(digits: string): string[] {
  const keys = new Set<string>()
  const add = (value: string) => {
    if (value) keys.add(value)
  }
  add(digits)
  if (digits.startsWith("0")) add(digits.slice(1))
  if (digits.startsWith("54")) add(digits.slice(2))
  if (digits.startsWith("549")) add(`54${digits.slice(3)}`)
  const local = digits.replace(/^(?:54|0)/, "").replace(/^9(?=\d{10,11}$)/, "")
  add(local)
  add(`54${local}`)
  add(`549${local}`)
  return [...keys]
}

export function publicImage(imagen: string | null | undefined): string | null {
  if (!imagen) return null
  const value = imagen.trim()
  if (!value || value.includes("placeholder")) return null
  if (value.startsWith("/") && !value.startsWith("//")) return value
  try {
    const url = new URL(value)
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString()
  } catch {
    return null
  }
  return null
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return ""
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max)
}

function readQuantity(tipo: string, raw: unknown): number | null {
  const cantidad = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim().replace(",", ".")) : Number.NaN
  if (!Number.isFinite(cantidad) || cantidad <= 0) return null
  if (tipo === "peso" || tipo === "kilo") {
    const rounded = Math.round(cantidad * 1000) / 1000
    if (rounded <= 0 || rounded > 20) return null
    return rounded
  }
  if (!Number.isInteger(cantidad) || cantidad > 40) return null
  return cantidad
}

export function readPublicOrder(body: unknown): { ok: true; order: PublicOrderInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El pedido no tiene un formato válido." }
  }
  const data = body as Record<string, unknown>

  const nombre = cleanText(data.nombre, 60)
  if (!NAME_RE.test(nombre) || nombre.length < 2) {
    return { ok: false, error: "Escribí tu nombre." }
  }

  const apellido = cleanText(data.apellido, 60)
  if (apellido && !NAME_RE.test(apellido)) {
    return { ok: false, error: "El apellido tiene caracteres que no podemos guardar." }
  }

  const telefono = phoneDigits(cleanText(data.telefono, 20))
  if (telefono.length < 8 || telefono.length > 13) {
    return { ok: false, error: "El teléfono tiene que tener entre 8 y 13 números." }
  }

  const tipo = data.tipo === "envio" ? "envio" : data.tipo === "retiro" ? "retiro" : null
  if (!tipo) return { ok: false, error: "Elegí retiro en el local o envío." }

  const calle = cleanText(data.calle, 80)
  const numero = cleanText(data.numero, 12)
  const piso = cleanText(data.piso, 12) || null
  const departamento = cleanText(data.departamento, 12) || null
  if (tipo === "envio") {
    if (calle.length < 2) return { ok: false, error: "Para el envío necesitamos la calle." }
    if (!numero) return { ok: false, error: "Para el envío necesitamos el número." }
  }

  const fecha = cleanText(data.fecha, 10)
  const turno = data.turno === "mañana" || data.turno === "tarde" ? data.turno : null
  if (!turno) return { ok: false, error: "Elegí el turno, mañana o tarde." }

  const notas = cleanText(data.notas, MAX_NOTES)

  if (!Array.isArray(data.items) || data.items.length === 0) {
    return { ok: false, error: "El pedido está vacío." }
  }
  if (data.items.length > MAX_ITEMS) {
    return { ok: false, error: "El pedido tiene demasiados productos distintos." }
  }

  const merged = new Map<number, number>()
  for (const item of data.items) {
    if (!item || typeof item !== "object") return { ok: false, error: "Hay un producto inválido en el pedido." }
    const id = parsePositiveInt((item as { id?: unknown }).id)
    if (id == null || id === 999) return { ok: false, error: "Hay un producto que no se puede pedir online." }
    const previous = merged.get(id) ?? 0
    const cantidad = (item as { cantidad?: unknown }).cantidad
    const numeric = typeof cantidad === "number" ? cantidad : typeof cantidad === "string" ? Number(cantidad) : Number.NaN
    if (!Number.isFinite(numeric)) return { ok: false, error: "Hay una cantidad inválida." }
    merged.set(id, previous + numeric)
  }

  return {
    ok: true,
    order: {
      nombre,
      apellido: apellido || null,
      telefono,
      tipo,
      calle: tipo === "envio" ? calle : "",
      numero: tipo === "envio" ? numero : "",
      piso: tipo === "envio" ? piso : null,
      departamento: tipo === "envio" ? departamento : null,
      fecha,
      turno,
      notas,
      pago: data.pago,
      items: [...merged.entries()].map(([id, cantidad]) => ({ id, cantidad })),
    },
  }
}

/**
 * El precio sale siempre del catálogo. Lo que mande el navegador se ignora.
 */
export function quoteOrder(
  items: { id: number; cantidad: number }[],
  catalog: Map<number, CatalogProduct>,
  tipo: "retiro" | "envio",
  costoEnvio: number,
): { ok: true; lines: OrderLine[]; total: number; costoEnvio: number } | { ok: false; error: string } {
  if (!Number.isFinite(costoEnvio) || costoEnvio < 0) {
    return { ok: false, error: "El local no tiene cargado el costo de envío." }
  }
  if (tipo === "retiro") costoEnvio = 0

  const lines: OrderLine[] = []
  for (const item of items) {
    const product = catalog.get(item.id)
    if (!product) return { ok: false, error: "Hay un producto que ya no está disponible online." }
    if (!Number.isFinite(product.precio) || product.precio <= 0) {
      return { ok: false, error: `${product.nombre} no tiene un precio cargado.` }
    }
    const cantidad = readQuantity(product.tipoPrecio, item.cantidad)
    if (cantidad == null) {
      const unidad = product.tipoPrecio === "peso" || product.tipoPrecio === "kilo" ? "kilos" : "unidades"
      return { ok: false, error: `La cantidad de ${product.nombre} no es válida (${unidad}).` }
    }
    const porPeso = product.tipoPrecio === "peso" || product.tipoPrecio === "kilo"
    const subtotal = Math.round(cantidad * product.precio)
    lines.push({
      productId: product.id,
      nombre: product.nombre,
      cantidad,
      precio: product.precio,
      subtotal,
      unidadVenta: porPeso ? "kg" : "unidad",
      pesoReal: porPeso ? cantidad : null,
      vendidoPorUnidad: !porPeso,
    })
  }

  const total = lines.reduce((sum, line) => sum + line.subtotal, 0) + Math.round(costoEnvio)
  return { ok: true, lines, total, costoEnvio: tipo === "envio" ? Math.round(costoEnvio) : 0 }
}

export function orderSchedule(
  hours: OnlineDay[],
  fecha: string,
  turno: ShiftId,
  todayIso: string,
): { ok: true; stamp: string } | { ok: false; error: string } {
  const message = closedShiftMessage(hours, fecha, turno, todayIso)
  if (message) return { ok: false, error: message }
  return { ok: true, stamp: shiftStamp(fecha, turno) }
}

export function customerStatus(estado: string | null | undefined): { titulo: string; detalle: string; tono: "espera" | "ok" | "listo" | "mal" } {
  switch ((estado || "").toLowerCase()) {
    case "pendiente_confirmar":
      return {
        titulo: "Pendiente de confirmación",
        detalle: "Recibimos el pedido. El local lo tiene que aceptar.",
        tono: "espera",
      }
    case "pendiente":
      return {
        titulo: "Confirmado",
        detalle: "El local aceptó el pedido y lo va a preparar.",
        tono: "ok",
      }
    case "en_cocina":
      return {
        titulo: "En preparación",
        detalle: "Lo están preparando.",
        tono: "ok",
      }
    case "para_retirar":
      return {
        titulo: "Listo para retirar",
        detalle: "Ya lo podés pasar a buscar.",
        tono: "listo",
      }
    case "para_enviar":
      return {
        titulo: "Listo para enviar",
        detalle: "El pedido está listo y sale para tu dirección.",
        tono: "listo",
      }
    case "completado":
      return {
        titulo: "Entregado",
        detalle: "Este pedido ya se entregó.",
        tono: "ok",
      }
    case "cancelado":
      return {
        titulo: "Cancelado",
        detalle: "El local no pudo tomar este pedido. Si tenés dudas, comunicate con ellos.",
        tono: "mal",
      }
    default:
      return {
        titulo: "En proceso",
        detalle: "El local está trabajando en tu pedido.",
        tono: "ok",
      }
  }
}

export function sameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin")
  if (!origin) return true
  const host = request.headers.get("host")
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  const ip = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "desconocida"
  return ip.slice(0, 64)
}
