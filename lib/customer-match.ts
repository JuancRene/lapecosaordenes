export type MatchCustomer = {
  id: number
  nombre: string
  apellido?: string | null
  telefono: string
  ultimoPedido?: string | null
}

export type ScoredCustomer = MatchCustomer & {
  score: number
  motivo: string
  exacto: boolean
}

export type CustomerQuery = {
  nombre?: string
  apellido?: string
  telefono?: string
}

/** Apodos frecuentes en Argentina. La clave y los canónicos van sin tilde. */
export const DIMINUTIVES: Record<string, string[]> = {
  juani: ["juan"],
  juancho: ["juan"],
  juanito: ["juan"],
  pato: ["patricio"],
  flor: ["florencia"],
  florci: ["florencia"],
  caro: ["carolina"],
  guille: ["guillermo"],
  fede: ["federico"],
  nico: ["nicolas"],
  santi: ["santiago"],
  agus: ["agustin", "agustina"],
  maxi: ["maximiliano"],
  lu: ["lucia"],
  nacho: ["ignacio"],
  tincho: ["martin"],
  seba: ["sebastian"],
  fer: ["fernando", "fernanda"],
  vale: ["valeria", "valentin"],
  emi: ["emilia", "emiliano"],
  cami: ["camila"],
  lau: ["laura"],
  rodri: ["rodrigo"],
  fran: ["francisco", "francisca"],
  pepe: ["jose"],
  betty: ["beatriz"],
  manu: ["manuel", "manuela"],
  gaby: ["gabriela", "gabriel"],
  dani: ["daniel", "daniela"],
  sofi: ["sofia"],
  juli: ["julieta", "julian"],
  mili: ["milagros"],
}

export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function formatCustomerChoice(person: { nombre?: string | null; apellido?: string | null; telefono?: string | null }) {
  const nombre = (person.nombre || "").trim()
  const apellido = (person.apellido || "").trim()
  const titulo = [apellido, nombre].filter(Boolean).join(", ") || "Sin nombre"
  const digits = (person.telefono || "").replace(/\D/g, "")
  const telefono = digits.length >= 6 ? (person.telefono || "").trim() : "sin teléfono"
  const frase = digits.length >= 6 ? `Es ${titulo}, teléfono ${telefono}` : `Es ${titulo}`
  return { titulo, telefono, frase }
}

export function visibleCandidates<T>(pinned: boolean, candidatos: T[]): T[] {
  return pinned ? [] : candidatos
}

export function phoneDigits(value: string): string {
  let digits = value.replace(/\D/g, "")
  if (digits.startsWith("54")) digits = digits.slice(2)
  if (digits.startsWith("9") && digits.length > 10) digits = digits.slice(1)
  return digits
}

function phonesEqual(a: string, b: string): boolean {
  const left = phoneDigits(a)
  const right = phoneDigits(b)
  if (left.length < 8 || right.length < 8) return false
  const key = (value: string) => value.slice(-10)
  return key(left) === key(right)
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

function tokenScore(query: string, stored: string): { score: number; exact: boolean; motivo: string } {
  if (!query || !stored) return { score: 0, exact: false, motivo: "" }
  if (query === stored) return { score: 100, exact: true, motivo: "igual" }
  const aliases = DIMINUTIVES[query] || []
  if (aliases.includes(stored)) return { score: 86, exact: false, motivo: "diminutivo" }
  if (query.length >= 3 && stored.length >= 3 && (query.startsWith(stored) || stored.startsWith(query))) {
    return { score: 74, exact: false, motivo: "prefijo" }
  }
  const distance = editDistance(query, stored)
  if (query.length >= 4 && distance === 1) return { score: 62, exact: false, motivo: "typo" }
  if (query.length >= 7 && distance === 2) return { score: 52, exact: false, motivo: "typo" }
  return { score: 0, exact: false, motivo: "" }
}

function nameTokens(value: string): string[] {
  return fold(value).split(" ").filter((token) => token.length >= 2)
}

function bestAgainst(query: string, stored: string[]): { score: number; exact: boolean; motivo: string } {
  let best = { score: 0, exact: false, motivo: "" }
  for (const token of stored) {
    const scored = tokenScore(query, token)
    if (scored.score > best.score) best = scored
  }
  return best
}

export function rankCustomers(query: CustomerQuery, customers: MatchCustomer[]): {
  auto: ScoredCustomer | null
  candidatos: ScoredCustomer[]
} {
  const phone = (query.telefono || "").trim()
  const asked = nameTokens(`${query.nombre || ""} ${query.apellido || ""}`)
  const scored: ScoredCustomer[] = []

  for (const customer of customers) {
    if (phone && phonesEqual(phone, customer.telefono)) {
      scored.push({ ...customer, score: 100, motivo: "telefono", exacto: true })
      continue
    }
    if (!asked.length) continue

    const stored = nameTokens(`${customer.nombre} ${customer.apellido || ""}`)
    const hits = asked.map((token) => bestAgainst(token, stored))
    const strong = hits.every((hit) => hit.score >= 50)
    const useful = hits.filter((hit) => hit.score >= 50)
    if (!useful.length) continue
    const average = Math.round(useful.reduce((sum, hit) => sum + hit.score, 0) / asked.length)
    const score = strong ? average : Math.max(40, Math.round(average * 0.7))
    const exacto = strong && hits.every((hit) => hit.exact)
    scored.push({
      ...customer,
      score,
      motivo: hits.map((hit) => hit.motivo).filter(Boolean).join("+") || "parcial",
      exacto,
    })
  }

  scored.sort((a, b) => b.score - a.score || a.id - b.id)
  const candidatos = scored.slice(0, 5)
  const phoneHits = phone ? candidatos.filter((item) => item.motivo === "telefono") : []
  if (phoneHits.length === 1) return { auto: phoneHits[0], candidatos }

  const exactos = candidatos.filter((item) => item.exacto)
  if (exactos.length === 1) return { auto: exactos[0], candidatos }
  return { auto: null, candidatos }
}
