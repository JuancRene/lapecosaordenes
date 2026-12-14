import { getDatabase } from "@/lib/database"
import { rowsOf } from "@/lib/db-errors"
import { DIMINUTIVES, fold, phoneDigits, rankCustomers, type CustomerQuery, type MatchCustomer } from "@/lib/customer-match"
import { closestProducts, rankProducts } from "@/lib/product-match"
import type { CatalogProduct } from "@/lib/order-draft"

type ProductRow = {
  id_produto: number
  nome: string
  categoria?: string | null
  precio_unitario: number | string
  tipo_precio: string
  permite_venta_por_unidad?: boolean | null
}

function toCatalog(row: ProductRow): CatalogProduct {
  return {
    id: Number(row.id_produto),
    nombre: row.nome,
    categoria: row.categoria || "",
    precio: Number(row.precio_unitario) || 0,
    tipoPrecio: row.tipo_precio,
    permiteUnidad: Boolean(row.permite_venta_por_unidad),
  }
}

const productSelect = `
  id_producto as id_produto,
  nombre as nome,
  COALESCE(categoria, '') as categoria,
  precio_unitario,
  tipo_precio,
  COALESCE(permite_venta_por_unidad, false) as permite_venta_por_unidad
`

export async function loadActiveCatalog(): Promise<CatalogProduct[]> {
  const db = getDatabase()
  return rowsOf<ProductRow>(await db`
    SELECT ${db.unsafe(productSelect)}
    FROM productos
    WHERE activo = true
    ORDER BY nombre
  `).map(toCatalog)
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

export async function searchCatalog(query: string) {
  const catalog = await loadActiveCatalog()
  const fuertes = rankProducts(query, catalog).slice(0, 8)
  const candidatos = fuertes.length ? fuertes : closestProducts(query, catalog, 5)
  return {
    candidatos,
    aviso: fuertes.length
      ? "Hay coincidencias. Si hay más de una razonable, preguntá cuál es mostrando el nombre. No digas que no está en la carta."
      : candidatos.length
        ? "No es un match fuerte. Ofrecé estos parecidos por nombre o categoría. No digas que no hay."
        : "No hay nada parecido en la carta.",
  }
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
    const prefix = `${token}%`
    const word = `% ${token}%`
    remember(rowsOf<CustomerRow>(await db`
      SELECT ${db.unsafe(customerSelect)}
      FROM clientes c
      WHERE translate(lower(c.nombre), 'áéíóúüñ', 'aeiouun') ILIKE ${prefix}
         OR translate(lower(c.nombre), 'áéíóúüñ', 'aeiouun') ILIKE ${word}
         OR translate(lower(COALESCE(c.apellido, '')), 'áéíóúüñ', 'aeiouun') ILIKE ${prefix}
         OR translate(lower(COALESCE(c.apellido, '')), 'áéíóúüñ', 'aeiouun') ILIKE ${word}
      ORDER BY c.fecha_actualizacion DESC
      LIMIT 20
    `))
  }

  return rankCustomers(query, [...found.values()])
}

export async function catalogByIds(ids: number[]): Promise<CatalogProduct[]> {
  const unique = [...new Set(ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
  if (!unique.length) return []
  const rows = (await loadActiveCatalog()).filter((row) => unique.includes(row.id))
  return rows
}
