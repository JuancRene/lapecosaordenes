export interface ClientFields {
  id?: number
  nombre?: unknown
  apellido?: unknown
  telefono?: unknown
  direccion?: unknown
  calle?: unknown
  numero_calle?: unknown
  piso?: unknown
  departamento?: unknown
  fecha_creacion?: unknown
  fecha_actualizacion?: unknown
}

export interface NormalizedClient {
  id: number
  nombre: string
  apellido: string
  telefono: string
  direccion: string
  calle: string
  numero_calle: string
  piso: string
  departamento: string
  fecha_creacion: string
  fecha_actualizacion: string
}

/** Convierte null, undefined o números de la base a texto usable en inputs y búsquedas. */
export function asClientText(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  if (typeof value === "boolean") return value ? "true" : "false"
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString()
  return ""
}

export function asClientTextTrimmed(value: unknown): string {
  return asClientText(value).trim()
}

/** Nombre a persistir: null, undefined o solo espacios quedan como "". */
export function normalizeStoredNombre(value: unknown): string {
  return asClientTextTrimmed(value)
}

/** Une solo las partes no vacías: "Ana Pérez", "Pérez" o "Ana". */
export function formatClientFullName(nombre: unknown, apellido?: unknown): string {
  return [asClientTextTrimmed(nombre), asClientTextTrimmed(apellido)].filter(Boolean).join(" ")
}

/**
 * Etiqueta de listados: "Apellido, Nombre".
 * Si falta una parte, muestra solo la que existe, sin coma ni espacios de más.
 */
export function formatClientLabel(nombre: unknown, apellido?: unknown): string {
  const first = asClientTextTrimmed(nombre)
  const last = asClientTextTrimmed(apellido)
  if (last && first) return `${last}, ${first}`
  return last || first
}

/**
 * Igual que formatClientLabel. Si no hay apellido separado y el nombre trae
 * varias palabras, asume que la última es el apellido (datos viejos).
 */
export function formatClientLabelOrSplit(nombre: unknown, apellido?: unknown): string {
  const last = asClientTextTrimmed(apellido)
  const labeled = formatClientLabel(nombre, apellido)
  if (last || !labeled) return labeled

  const parts = labeled.split(/\s+/)
  if (parts.length === 1) return parts[0]
  return `${parts[parts.length - 1]}, ${parts.slice(0, -1).join(" ")}`
}

export function normalizeClient(raw: ClientFields | null | undefined): NormalizedClient {
  const id = typeof raw?.id === "number" ? raw.id : Number(raw?.id)
  return {
    id: Number.isSafeInteger(id) ? id : 0,
    nombre: asClientText(raw?.nombre),
    apellido: asClientText(raw?.apellido),
    telefono: asClientText(raw?.telefono),
    direccion: asClientText(raw?.direccion),
    calle: asClientText(raw?.calle),
    numero_calle: asClientText(raw?.numero_calle),
    piso: asClientText(raw?.piso),
    departamento: asClientText(raw?.departamento),
    fecha_creacion: asClientText(raw?.fecha_creacion),
    fecha_actualizacion: asClientText(raw?.fecha_actualizacion),
  }
}

export function normalizeClients(raw: unknown): NormalizedClient[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const client = normalizeClient(item as ClientFields)
    return client.id > 0 ? [client] : []
  })
}

const CLIENT_SEARCH_FIELDS = [
  "nombre",
  "apellido",
  "telefono",
  "direccion",
  "calle",
  "numero_calle",
  "piso",
  "departamento",
] as const

/** Minúsculas, sin tildes y sin espacios de más, para comparar búsquedas. */
export function foldSearchText(value: unknown): string {
  return asClientText(value)
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

/** Parte el término en palabras ya normalizadas. */
export function tokenizeSearchQuery(searchTerm: unknown): string[] {
  const folded = foldSearchText(searchTerm)
  return folded ? folded.split(" ") : []
}

export function clientMatchesSearch(client: ClientFields, searchTerm: string): boolean {
  const tokens = tokenizeSearchQuery(searchTerm)
  if (tokens.length === 0) return true

  const fields = CLIENT_SEARCH_FIELDS.map((field) => foldSearchText(client[field]))
  return tokens.every((token) => fields.some((field) => field.includes(token)))
}
