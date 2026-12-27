import { foldSearchText, tokenizeSearchQuery } from "./client-fields"

export interface OrderSearchFields {
  id_pedido?: unknown
  nombre_cliente?: unknown
  apellido_cliente?: unknown
}

function orderIdText(order: OrderSearchFields): string {
  if (order.id_pedido == null) return ""
  return String(order.id_pedido)
}

/**
 * Búsqueda de la pantalla de Pedidos: número de pedido, nombre y apellido.
 * El teléfono no participa, para que un número como "501" no traiga
 * clientes cuyo teléfono contiene esos dígitos.
 */
export function orderMatchesSearch(order: OrderSearchFields, searchTerm: string): boolean {
  const trimmed = typeof searchTerm === "string" ? searchTerm.trim() : ""
  if (!trimmed) return true

  const query = trimmed.replace(/^#/, "")
  const searchNumber = query.replace(/^0+/, "")
  const orderNumber = orderIdText(order)
  const orderNumberNoZeros = orderNumber.replace(/^0+/, "")

  if (query && orderNumber.includes(query)) return true
  if (searchNumber && orderNumberNoZeros.includes(searchNumber)) return true

  const tokens = tokenizeSearchQuery(query)
  if (tokens.length === 0) return false

  const nombre = foldSearchText(order.nombre_cliente)
  const apellido = foldSearchText(order.apellido_cliente)
  const fullName = `${nombre} ${apellido}`.trim()

  return tokens.every((token) => nombre.includes(token) || apellido.includes(token) || fullName.includes(token))
}

export function filterOrdersBySearch<T extends OrderSearchFields>(orders: T[], searchTerm: string): T[] {
  return orders.filter((order) => orderMatchesSearch(order, searchTerm))
}
