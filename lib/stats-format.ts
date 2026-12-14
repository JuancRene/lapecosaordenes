export const SHOP_ZONE = "America/Argentina/Cordoba"
export const MAX_RANGE_DAYS = 366
export const HISTORY_PAGE_SIZE = 25
export const CSV_ROW_LIMIT = 5000

export const ORDER_STATUSES = [
  "pendiente",
  "pendiente de precio",
  "confirmado",
  "en cocina",
  "activo",
  "para retirar",
  "para enviar",
  "completado",
  "cancelado",
] as const

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function cordobaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/** Calendar day in Córdoba. A timestamp without zone is already wall-clock time from the shop. */
export function shopCalendarDay(value: string | Date): string {
  if (value instanceof Date) return cordobaToday(value)
  const trimmed = value.trim()
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed)
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(trimmed)
  if (match && !hasZone) return match[1]
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return match?.[1] ?? ""
  return cordobaToday(date)
}

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function daysInclusive(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  return Math.round((end - start) / 86_400_000) + 1
}

export function eachDate(from: string, to: string): string[] {
  const dates: string[] = []
  let cursor = from
  while (cursor <= to && dates.length <= MAX_RANGE_DAYS) {
    dates.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return dates
}

export type Turno = "manana" | "tarde"

export function parseTurno(value: string | null): { turno: Turno | null; error?: string } {
  if (!value || value === "todos") return { turno: null }
  const normalized = value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
  if (normalized === "manana" || normalized === "morning") return { turno: "manana" }
  if (normalized === "tarde" || normalized === "afternoon") return { turno: "tarde" }
  return { turno: null, error: "El turno tiene que ser mañana, tarde o todos." }
}

export function turnoLabel(turno: Turno): string {
  return turno === "manana" ? "Mañana" : "Tarde"
}

export function tipoLabel(tipo: string): string {
  const value = tipo.toLowerCase()
  if (value === "envio") return "Envío"
  if (value === "retiro") return "Retiro"
  if (!value || value === "otro") return "Otro"
  return tipo
}

export function readStatsQuery(searchParams: { get(name: string): string | null }, now = new Date()) {
  const range = parseRange(searchParams.get("desde"), searchParams.get("hasta"), now)
  const turno = parseTurno(searchParams.get("turno"))
  return {
    from: range.from,
    to: range.to,
    turno: turno.turno,
    error: range.error || turno.error,
  }
}

export function readHistoryQuery(searchParams: { get(name: string): string | null }, now = new Date()) {
  const stats = readStatsQuery(searchParams, now)
  const status = parseStatus(searchParams.get("estado"))
  const search = parseSearch(searchParams.get("q"))
  const pageRaw = searchParams.get("pagina")
  const pageNumber = pageRaw ? Number(pageRaw) : 1
  const page = Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= 10000 ? pageNumber : 1
  const pageError = pageRaw && pageNumber !== page ? "La página no es válida." : undefined
  return {
    ...stats,
    estado: status.estado,
    text: search.text,
    orderNumber: search.orderNumber,
    page,
    error: stats.error || status.error || search.error || pageError,
  }
}

export function parseRange(
  fromValue: string | null,
  toValue: string | null,
  now = new Date(),
): { from: string; to: string; error?: string } {
  const today = cordobaToday(now)
  if (fromValue && !isIsoDate(fromValue)) {
    return { from: today, to: today, error: "La fecha desde no es válida." }
  }
  if (toValue && !isIsoDate(toValue)) {
    return { from: today, to: today, error: "La fecha hasta no es válida." }
  }
  const to = toValue && isIsoDate(toValue) ? toValue : today
  const from = fromValue && isIsoDate(fromValue) ? fromValue : addDays(to, -13)
  if (from > to) {
    return { from, to, error: "La fecha desde tiene que ser anterior o igual a la fecha hasta." }
  }
  if (daysInclusive(from, to) > MAX_RANGE_DAYS) {
    return { from, to, error: "El rango máximo es de un año." }
  }
  return { from, to }
}

export function rangeBounds(from: string, to: string): { start: string; endExclusive: string } {
  return {
    start: `${from} 00:00:00`,
    endExclusive: `${addDays(to, 1)} 00:00:00`,
  }
}

export function parseStatus(value: string | null): { estado: string | null; error?: string } {
  if (!value || value === "todos") return { estado: null }
  const estado = value.trim().toLowerCase()
  if (!ORDER_STATUSES.includes(estado as (typeof ORDER_STATUSES)[number])) {
    return { estado: null, error: "Ese estado no está en la lista." }
  }
  return { estado }
}

export function parseSearch(value: string | null): {
  text: string | null
  orderNumber: string | null
  error?: string
} {
  const trimmed = (value ?? "").trim()
  if (!trimmed) return { text: null, orderNumber: null }
  if (trimmed.length > 80) return { text: null, orderNumber: null, error: "La búsqueda es demasiado larga." }
  if (/^[#\s]*\d{1,6}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, "").replace(/^0+(?=\d)/, "")
    return { text: null, orderNumber: digits }
  }
  return { text: trimmed, orderNumber: null }
}

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  if (digits.length < 4) return "****"
  return `***${digits.slice(-4)}`
}

export function customerLabel(apellido: string | null | undefined, nombre: string | null | undefined): string {
  const label = [apellido?.trim(), nombre?.trim()].filter(Boolean).join(", ")
  return label || "Sin nombre"
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatQuantity(value: number, unidad: string): string {
  if (unidad === "kg") {
    return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(value)} kg`
  }
  const rounded = Number.isInteger(value) ? value : Math.round(value * 1000) / 1000
  const unit = unidad === "porcion" ? "porción" : "u."
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(rounded)} ${unit}`
}

export function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-")
  if (!year || !month || !day) return isoDate
  return `${day}/${month}/${year}`
}

export function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
  if (/[";\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(";"), ...rows.map((row) => row.map(csvCell).join(";"))]
  return `\uFEFF${lines.join("\r\n")}\r\n`
}

export function csvNumber(value: number, digits = 2): string {
  return value.toFixed(digits).replace(".", ",")
}

export function ventasToCsv(report: {
  porDia: Array<{ fecha: string; manana: number; tarde: number; pedidosManana: number; pedidosTarde: number }>
  resumen: { pedidos: number; ventas: number; ticketPromedio: number }
}): string {
  const rows: unknown[][] = []
  for (const day of report.porDia) {
    rows.push(dayRow(day.fecha, "Mañana", day.pedidosManana, day.manana))
    rows.push(dayRow(day.fecha, "Tarde", day.pedidosTarde, day.tarde))
  }
  rows.push([
    "Total",
    "",
    report.resumen.pedidos,
    csvNumber(report.resumen.ventas),
    csvNumber(report.resumen.ticketPromedio),
  ])
  return toCsv(["Fecha", "Turno", "Pedidos", "Ventas", "Ticket promedio"], rows)
}

function dayRow(fecha: string, turno: string, pedidos: number, ventas: number): unknown[] {
  const ticket = pedidos > 0 ? ventas / pedidos : 0
  return [formatDisplayDate(fecha), turno, pedidos, csvNumber(ventas), csvNumber(ticket)]
}

export function historialToCsv(
  rows: Array<{
    numero: string
    fecha: string
    hora: string
    turno: Turno
    cliente: string
    telefono: string
    tipo: string
    estado: string
    total: number
  }>,
): string {
  return toCsv(
    ["Número", "Fecha", "Hora", "Turno", "Cliente", "Teléfono", "Tipo", "Estado", "Total"],
    rows.map((row) => [
      row.numero,
      formatDisplayDate(row.fecha),
      row.hora,
      turnoLabel(row.turno),
      row.cliente,
      row.telefono,
      tipoLabel(row.tipo),
      row.estado,
      csvNumber(row.total),
    ]),
  )
}
