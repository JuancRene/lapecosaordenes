import { getDatabase } from "@/lib/database"
import { rowsOf } from "@/lib/db-errors"
import { DIMINUTIVES, fold, phoneDigits, rankCustomers, type CustomerQuery, type MatchCustomer } from "@/lib/customer-match"
import type { CatalogProduct } from "@/lib/order-draft"

type ProductRow = {
  id_produto: number
  nome: string
  precio_unitario: number | string
  tipo_precio: string
}

type CustomerRow = MatchCustomer & { ultimo_pedido?: string | null }

const customerSelect = `
  c.id, c.nombre, c.apellido, c.telefono,
  (
    SELECT to_char(MAX(p.hora_creacion), 'YYYY-MM-DD')
    FROM pedidos p
    WHERE p.telefono_cliente = c.telefono
  ) AS ultimo_pedido
`

export async function searchCatalog(query: string): Promise<CatalogProduct[]> {
  const db = getDatabase()
  const needle = `%${query.trim()}%`
  const rows = rowsOf<ProductRow>(await db`
    SELECT id_producto as id_produto, nombre as nome, precio_unitario, tipo_precio
    FROM productos
    WHERE activo = true
      AND (nombre ILIKE ${needle} OR categoria ILIKE ${needle})
    ORDER BY nombre
    LIMIT 8
  `)
  return rows.map((row) => ({
    id: Number(row.id_produto),
    nombre: row.nome,
    precio: Number(row.precio_unitario) || 0,
    tipoPrecio: row.tipo_precio,
  }))
}

export async function findCustomers(query: CustomerQuery) {
  const db = getDatabase()
  const found = new Map<number, MatchCustomer>()
  const remember = (rows: CustomerRow[]) => {
    for (const row of rows) {
      found.set(Number(row.id), {
        id: Number(row.id),
        nombre: row.nombre,
        apellido: row.apellido,
        telefono: row.telefono,
        ultimoPedido: row.ultimo_pedido || null,
      })
    }
  }

  const phone = phoneDigits(query.telefono || "").slice(-10)
  if (phone.length >= 8) {
    remember(rowsOf<CustomerRow>(await db`
      SELECT ${db.unsafe(customerSelect)}
      FROM clientes c
      WHERE right(regexp_replace(c.telefono, '\\D', '', 'g'), 10) = ${phone}
      LIMIT 5
    `))
  }

  const tokens = new Set<string>()
  for (const part of [query.nombre, query.apellido]) {
    for (const token of fold(part || "").split(" ")) {
      if (token.length < 3) continue
      tokens.add(token.slice(0, 4))
      for (const alias of DIMINUTIVES[token] || []) tokens.add(alias.slice(0, 4))
    }
  }
  for (const token of tokens) {
    const pattern = `${token}%`
    remember(rowsOf<CustomerRow>(await db`
      SELECT ${db.unsafe(customerSelect)}
      FROM clientes c
      WHERE translate(lower(c.nombre), 'áéíóúüñ', 'aeiouun') ILIKE ${pattern}
         OR translate(lower(COALESCE(c.apellido, '')), 'áéíóúüñ', 'aeiouun') ILIKE ${pattern}
      ORDER BY c.fecha_actualizacion DESC
      LIMIT 20
    `))
  }

  return rankCustomers(query, [...found.values()])
}

export async function catalogByIds(ids: number[]): Promise<CatalogProduct[]> {
  const unique = [...new Set(ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
  if (!unique.length) return []
  const db = getDatabase()
  const rows = rowsOf<ProductRow>(await db`
    SELECT id_producto as id_produto, nombre as nome, precio_unitario, tipo_precio
    FROM productos
    WHERE activo = true
  `).filter((row) => unique.includes(Number(row.id_produto)))
  return rows.map((row) => ({
    id: Number(row.id_produto),
    nombre: row.nome,
    precio: Number(row.precio_unitario) || 0,
    tipoPrecio: row.tipo_precio,
  }))
}
