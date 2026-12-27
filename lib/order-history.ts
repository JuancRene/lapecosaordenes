import { clientMatchesSearch, foldSearchText } from "./client-fields"
import {
  getDeliveryDateValue,
  getDeliveryDay,
  getDeliveryShift,
  type DeliveryDateSource,
} from "./delivery-date"

export type HistoryStatusFilter = "todos" | "completado" | "cancelado"
export type HistoryTypeFilter = "todos" | "retiro" | "envio"
export type HistoryShiftFilter = "todos" | "morning" | "afternoon"
export type HistorySort = "recent" | "delivery" | "number"

export interface HistoryOrder extends DeliveryDateSource {
  id_pedido: number
  nombre_cliente?: unknown
  apellido_cliente?: unknown
  telefono_cliente?: unknown
  tipo_pedido?: unknown
  estado?: unknown
  fecha?: unknown
  hora_creacion?: unknown
  fecha_pedido?: unknown
}

export interface HistoryFilters {
  status?: HistoryStatusFilter
  type?: HistoryTypeFilter
  search?: string
  date?: string
  shift?: HistoryShiftFilter
}

export function normalizeHistoryStatus(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

export function isCompletedHistoryStatus(value: unknown): boolean {
  return normalizeHistoryStatus(value) === "completado"
}

export function isCancelledHistoryStatus(value: unknown): boolean {
  return normalizeHistoryStatus(value) === "cancelado"
}

/** Pedidos que ya salieron del flujo activo: completados o cancelados. */
export function isHistoryOrderStatus(value: unknown): boolean {
  return isCompletedHistoryStatus(value) || isCancelledHistoryStatus(value)
}

/** Pedidos que siguen en la pantalla principal de Pedidos. */
export function isActiveOrderStatus(value: unknown): boolean {
  return !isHistoryOrderStatus(value)
}

function normalizeOrderType(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

function orderIdText(order: HistoryOrder): string {
  return String(order.id_pedido ?? "")
}

function paddedOrderId(order: HistoryOrder): string {
  return orderIdText(order).padStart(4, "0")
}

function digitsOnly(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "")
}

export function historyOrderMatchesSearch(order: HistoryOrder, searchTerm: string): boolean {
  const trimmed = typeof searchTerm === "string" ? searchTerm.trim() : ""
  if (!trimmed) return true

  const query = trimmed.replace(/^#/, "")
  const queryDigits = digitsOnly(query)
  const orderId = orderIdText(order)
  const paddedId = paddedOrderId(order)

  if (query && (orderId.includes(query) || paddedId.includes(query))) return true
  if (queryDigits && (orderId === queryDigits.replace(/^0+/, "") || paddedId.includes(queryDigits))) return true

  const phoneDigits = digitsOnly(order.telefono_cliente)
  if (queryDigits.length >= 3 && phoneDigits.includes(queryDigits)) return true

  const foldedQuery = foldSearchText(query)
  const foldedPhone = foldSearchText(order.telefono_cliente)
  if (foldedQuery && foldedPhone.includes(foldedQuery)) return true

  return clientMatchesSearch(
    {
      nombre: order.nombre_cliente,
      apellido: order.apellido_cliente,
      telefono: order.telefono_cliente,
    },
    query,
  )
}

function matchesShift(order: HistoryOrder, shift: HistoryShiftFilter): boolean {
  if (shift === "todos") return true
  const actual = getDeliveryShift(getDeliveryDateValue(order))
  if (shift === "morning") return actual === "mañana"
  return actual === "tarde"
}

export function filterHistoryOrders<T extends HistoryOrder>(orders: T[], filters: HistoryFilters = {}): T[] {
  const status = filters.status ?? "todos"
  const type = filters.type ?? "todos"
  const shift = filters.shift ?? "todos"
  const date = filters.date?.trim() ?? ""
  const search = filters.search ?? ""

  return orders.filter((order) => {
    if (!isHistoryOrderStatus(order.estado)) return false
    if (status === "completado" && !isCompletedHistoryStatus(order.estado)) return false
    if (status === "cancelado" && !isCancelledHistoryStatus(order.estado)) return false
    if (type !== "todos" && normalizeOrderType(order.tipo_pedido) !== type) return false
    if (date && getDeliveryDay(getDeliveryDateValue(order)) !== date) return false
    if (!matchesShift(order, shift)) return false
    if (!historyOrderMatchesSearch(order, search)) return false
    return true
  })
}

function parseTimestamp(value: unknown): number {
  if (typeof value !== "string" || !value.trim()) return 0
  const normalized = value.includes("T") ? value : value.replace(" ", "T")
  const parsed = Date.parse(normalized)
  return Number.isNaN(parsed) ? 0 : parsed
}

function recentTimestamp(order: HistoryOrder): number {
  return (
    parseTimestamp(order.hora_creacion) ||
    parseTimestamp(order.fecha) ||
    parseTimestamp(order.fecha_pedido) ||
    parseTimestamp(getDeliveryDateValue(order)) ||
    order.id_pedido ||
    0
  )
}

function deliveryTimestamp(order: HistoryOrder): number {
  return parseTimestamp(getDeliveryDateValue(order))
}

export function sortHistoryOrders<T extends HistoryOrder>(orders: T[], sort: HistorySort = "recent"): T[] {
  const copy = [...orders]
  copy.sort((a, b) => {
    if (sort === "number") return (b.id_pedido || 0) - (a.id_pedido || 0)

    if (sort === "delivery") {
      const diff = deliveryTimestamp(b) - deliveryTimestamp(a)
      return diff !== 0 ? diff : (b.id_pedido || 0) - (a.id_pedido || 0)
    }

    const diff = recentTimestamp(b) - recentTimestamp(a)
    return diff !== 0 ? diff : (b.id_pedido || 0) - (a.id_pedido || 0)
  })
  return copy
}

export function summarizeHistoryOrders(orders: HistoryOrder[]): {
  total: number
  completed: number
  cancelled: number
} {
  let completed = 0
  let cancelled = 0

  for (const order of orders) {
    if (isCompletedHistoryStatus(order.estado)) completed += 1
    else if (isCancelledHistoryStatus(order.estado)) cancelled += 1
  }

  return {
    total: completed + cancelled,
    completed,
    cancelled,
  }
}

/** Resumen de las tarjetas: fecha, turno, tipo y búsqueda, siempre con todos los estados. */
export function summarizeFilteredHistoryOrders(
  orders: HistoryOrder[],
  filters: Omit<HistoryFilters, "status"> = {},
): {
  total: number
  completed: number
  cancelled: number
} {
  return summarizeHistoryOrders(filterHistoryOrders(orders, { ...filters, status: "todos" }))
}
