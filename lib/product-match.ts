import { fold } from "./customer-match"
import type { CatalogProduct } from "@/lib/order-draft"

export type ScoredProduct = CatalogProduct & {
  score: number
  motivo: string
}

const STOP = new Set([
  "de", "del", "la", "las", "el", "los", "y", "e", "con", "para", "un", "una",
  "por", "al", "en", "a", "o", "u", "que", "su", "sus", "lo", "los",
])

/** Apodos de la carta. La clave ya va en singular y sin tilde. */
const FOOD: Record<string, string[]> = {
  milanga: ["milanesa"],
  mila: ["milanesa"],
}

export function singularize(token: string): string {
  if (token.length <= 3) return token
  if (token.endsWith("ces")) return `${token.slice(0, -3)}z`
  if (token.endsWith("es") && token.length > 4 && !"aeiou".includes(token.at(-3) || "")) {
    return token.slice(0, -2)
  }
  if (token.endsWith("s") && "aeiou".includes(token.at(-2) || "")) return token.slice(0, -1)
  return token
}

export function queryTokens(value: string): string[] {
  const tokens: string[] = []
  for (const raw of fold(value).split(" ")) {
    if (!raw || STOP.has(raw) || /^\d+$/.test(raw)) continue
    const token = singularize(raw)
    if (token && !STOP.has(token)) tokens.push(token)
  }
  return tokens
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3
  const row = Array.from({ length: a.length + 1 }, (_, index) => index)
  for (let j = 1; j <= b.length; j += 1) {
    let previous = row[0]
    row[0] = j
    for (let i = 1; i <= a.length; i += 1) {
      const current = row[i]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[i] = Math.min(row[i] + 1, row[i - 1] + 1, previous + cost)
      previous = current
    }
  }
  return row[a.length]
}

function trigramDice(a: string, b: string): number {
  const grams = (value: string) => {
    const padded = `  ${value} `
    const set = new Set<string>()
    for (let index = 0; index < padded.length - 2; index += 1) set.add(padded.slice(index, index + 3))
    return set
  }
  const left = grams(a)
  const right = grams(b)
  let shared = 0
  for (const gram of left) if (right.has(gram)) shared += 1
  return (2 * shared) / (left.size + right.size || 1)
}

function tokenScore(query: string, stored: string, fromCategory: boolean): number {
  const forms = [query, ...(FOOD[query] || [])]
  let best = 0
  for (const form of forms) {
    if (form === stored) best = Math.max(best, fromCategory ? 78 : 100)
    else if (form.length >= 3 && stored.length >= 3 && (form.startsWith(stored) || stored.startsWith(form))) {
      best = Math.max(best, 74)
    } else {
      const distance = editDistance(form, stored)
      if (form.length >= 4 && distance === 1) best = Math.max(best, 62)
      else if (form.length >= 7 && distance === 2) best = Math.max(best, 52)
      else if (form.length >= 6 && stored.length >= 6 && trigramDice(form, stored) >= 0.5) best = Math.max(best, 55)
    }
  }
  return best
}

function fieldTokens(value: string): string[] {
  return queryTokens(value)
}

export function rankProducts(query: string, products: CatalogProduct[]): ScoredProduct[] {
  const tokens = queryTokens(query)
  if (!tokens.length) return []
  const scored: ScoredProduct[] = []
  for (const product of products) {
    const name = fieldTokens(product.nombre)
    const category = fieldTokens(product.categoria || "")
    const parts: number[] = []
    const reasons: string[] = []
    let missed = false
    for (const token of tokens) {
      let best = 0
      let where = ""
      for (const stored of name) {
        const score = tokenScore(token, stored, false)
        if (score > best) {
          best = score
          where = "nombre"
        }
      }
      for (const stored of category) {
        const score = tokenScore(token, stored, true)
        if (score > best) {
          best = score
          where = "categoria"
        }
      }
      if (best < 50) {
        missed = true
        break
      }
      parts.push(best)
      reasons.push(where)
    }
    if (missed || !parts.length) continue
    const score = Math.min(...parts)
    scored.push({ ...product, score, motivo: reasons.join("+") })
  }
  scored.sort((a, b) => b.score - a.score || a.nombre.localeCompare(b.nombre))
  return scored
}

export function saleLabel(product: CatalogProduct): string {
  if (product.tipoPrecio === "kilo" || product.tipoPrecio === "peso") {
    return product.permiteUnidad ? "kg o unidad" : "kg"
  }
  if (product.tipoPrecio === "porcion") return "porcion"
  return "unidad"
}

/** La carta entra en el prompt si entra en unos cientos de productos. */
export function compactCatalog(products: CatalogProduct[], limit = 400): string | null {
  if (!products.length || products.length > limit) return null
  return products
    .map((product) => `${product.id} | ${product.nombre} | ${product.categoria || ""} | ${saleLabel(product)} | ${product.precio}`)
    .join("\n")
}
